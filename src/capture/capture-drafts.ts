import { sql } from "@payloadcms/db-postgres";
import {
  commitTransaction,
  initTransaction,
  killTransaction,
  type PayloadRequest,
} from "payload";

import {
  relationshipId,
  requireActiveHouseholdMembership,
  type ActiveHouseholdMembership,
} from "../access/household-access";
import {
  recipeContentData,
  recipeContentFromDoc,
} from "../collections/fields/recipe-content-fields";
import { cacheRemoteImage } from "../media/media-storage";
import type { CaptureDraft, Recipe } from "../payload-types";
import { queueRecipeTranslations } from "../recipes/automatic-translation";
import { INGREDIENT_PICKS_CONTEXT } from "../ingredients/recipe-ingredient-mapping";
import {
  normalizeRecipeContent,
  type PartialRecipeContent,
  type RecipeContent,
} from "../recipes/recipe-content";
import {
  estimatedFieldsFrom,
  keptEstimates,
  withoutEstimates,
  type EstimableField,
} from "../recipes/recipe-estimates";
import { folderIds } from "../recipes/recipe-folder-rules";
import { normalizeLanguageCode } from "../recipes/languages";
import { requireSavableRecipe } from "../recipes/recipe-savability";
import { normalizeSourceUrl } from "../sources/source-url";
import { handDraftVideoToSource } from "../sources/source-video";
import { requireLinkFromText } from "./shared-url";
import type { LinkSearchData } from "./link-search";
import { memberMessage } from "../i18n/server-messages";

/**
 * Capture drafts: submit a Source, let extraction run in the background,
 * review, then confirm into a Recipe (or retry / delete). Every operation
 * here acts for the requesting Household member with access control on.
 * Background extraction runs as a durable Workflow SDK run
 * (src/workflows/capture-extraction.ts).
 */
export type CaptureSubmission = {
  draftId: number | null;
  recipeId: number | null;
};

export type StartExtraction = (draftId: number, attempt: number) => Promise<void>;

// Loaded lazily: the workflow module imports the Payload config, which
// imports this module.
let startExtraction: StartExtraction = async (draftId, attempt) => {
  const { startCaptureExtraction } = await import(
    "../workflows/start-capture-extraction"
  );
  await startCaptureExtraction(draftId, attempt);
};

/** Replaces the background extraction starter (for tests). */
export function configureCaptureExtraction(starter: StartExtraction) {
  startExtraction = starter;
}

function relationshipIdOrNull(value: number | { id: number } | null | undefined) {
  return value == null ? null : typeof value === "object" ? value.id : value;
}

function hostnameTitle(normalizedUrl: string): string {
  return new URL(normalizedUrl).hostname.replace(/^www\./, "");
}

async function findDraftByUrl(req: PayloadRequest, normalizedUrl: string) {
  const drafts = await req.payload.find({
    collection: "capture-drafts",
    where: {
      or: [
        { normalizedUrl: { equals: normalizedUrl } },
        { linkedNormalizedUrl: { equals: normalizedUrl } },
      ],
    },
    limit: 1,
    depth: 0,
    overrideAccess: false,
    req,
  });

  return drafts.docs[0];
}

async function findSourceByUrl(req: PayloadRequest, normalizedUrl: string) {
  const sources = await req.payload.find({
    collection: "sources",
    where: { normalizedUrl: { equals: normalizedUrl } },
    limit: 1,
    depth: 0,
    overrideAccess: false,
    req,
  });

  return sources.docs[0];
}

/** The Recipe whose Source or Discovery Source this is. */
async function findRecipeBySource(req: PayloadRequest, sourceId: number) {
  const recipes = await req.payload.find({
    collection: "recipes",
    where: { or: [{ source: { equals: sourceId } }, { alsoSeenOn: { in: [sourceId] } }] },
    limit: 1,
    depth: 0,
    overrideAccess: false,
    req,
  });

  return recipes.docs[0];
}

export async function queueExtraction(
  req: PayloadRequest,
  draft: CaptureDraft,
): Promise<void> {
  try {
    await startExtraction(draft.id, draft.attempt);
  } catch (error) {
    req.payload.logger.error({
      err: error,
      msg: `Could not start extraction for Capture draft ${draft.id}.`,
    });
    await req.payload.update({
      collection: "capture-drafts",
      id: draft.id,
      data: {
        status: "failed",
        errorMessage: memberMessage("capture.notStarted"),
      },
      overrideAccess: false,
      req,
    });
  }
}

/** What the member supplied with a link; it is read instead of the link. */
export type SuppliedInput =
  | { kind: "text"; pastedText: string }
  | { kind: "page"; pageHtml: string; suppliedImage: number | null; pastedText: null };

/** Reads an existing draft again, from what the member supplied. */
export async function restartWithInput(
  req: PayloadRequest,
  draft: CaptureDraft,
  input: SuppliedInput,
): Promise<CaptureDraft> {
  const updated = await req.payload.update({
    collection: "capture-drafts",
    id: draft.id,
    data: {
      ...input,
      status: "processing",
      attempt: draft.attempt + 1,
      errorMessage: null,
    },
    depth: 0,
    overrideAccess: false,
    req,
  });

  await queueExtraction(req, updated);
  return updated;
}

async function createUrlDraft(
  req: PayloadRequest,
  active: ActiveHouseholdMembership,
  url: string,
  normalizedUrl: string,
  { recipeId, input }: { recipeId?: number; input?: SuppliedInput } = {},
): Promise<CaptureDraft> {
  try {
    const draft = await req.payload.create({
      collection: "capture-drafts",
      data: {
        household: Number(active.householdId),
        createdBy: Number(active.membershipId),
        status: "processing",
        sourceUrl: url,
        normalizedUrl,
        identityKey: `${active.householdId}:${normalizedUrl}`,
        attempt: 1,
        title: hostnameTitle(normalizedUrl),
        recipe: recipeId ?? null,
        ...input,
      },
      depth: 0,
      overrideAccess: false,
      req,
    });

    await queueExtraction(req, draft);
    return draft;
  } catch (error) {
    // A concurrent submission of the same Source won the unique identity.
    const existing = await findDraftByUrl(req, normalizedUrl);
    if (existing) {
      return input ? restartWithInput(req, existing, input) : existing;
    }
    throw error;
  }
}

/** What a link submission did: started a Capture, or found the link already known. */
export type LinkCaptureOutcome = "started" | "already-saved" | "already-in-progress";

export type LinkCaptureResult = CaptureSubmission & {
  outcome: LinkCaptureOutcome;
  /** The title of the Recipe or Capture draft the link resolved to. */
  title: string | null;
};

/**
 * Submits a Source URL and says what happened. A known Source opens its
 * existing Recipe or Capture draft; otherwise a draft is created immediately
 * and extraction starts. The Link tab (`submitCapture`) and the iPhone
 * Shortcut endpoint both use this.
 *
 * With `loadInput` (called only when no Recipe has this Source), the draft
 * is read from the member's text or page from its first attempt. The link
 * itself is never read, so no such reading can finish late and win.
 */
export async function submitLinkCapture(
  req: PayloadRequest,
  url: string,
  loadInput?: () => Promise<SuppliedInput>,
): Promise<LinkCaptureResult> {
  const active = await requireActiveHouseholdMembership(req);
  const originalUrl = requireLinkFromText(url);
  const normalizedUrl = normalizeSourceUrl(originalUrl);
  const source = await findSourceByUrl(req, normalizedUrl);

  if (source) {
    const recipe = await findRecipeBySource(req, source.id);
    if (recipe) {
      return {
        draftId: null,
        recipeId: recipe.id,
        outcome: "already-saved",
        title: recipe.title ?? null,
      };
    }
  }

  const input = await loadInput?.();
  const existingDraft = await findDraftByUrl(req, normalizedUrl);
  if (existingDraft) {
    if (input) {
      await restartWithInput(req, existingDraft, input);
    }
    return {
      draftId: existingDraft.id,
      recipeId: null,
      outcome: "already-in-progress",
      title: existingDraft.title ?? null,
    };
  }

  const draft = await createUrlDraft(req, active, originalUrl, normalizedUrl, { input });
  return { draftId: draft.id, recipeId: null, outcome: "started", title: draft.title ?? null };
}

/** The Link tab: like `submitLinkCapture`, without the outcome. */
export async function submitCapture(
  req: PayloadRequest,
  url: string,
  loadInput?: () => Promise<SuppliedInput>,
): Promise<CaptureSubmission> {
  const { draftId, recipeId } = await submitLinkCapture(req, url, loadInput);
  return { draftId, recipeId };
}

/**
 * "Capture again" for an existing Recipe (link-only or partial): same
 * Capture flow. `sourceId` captures one of its Discovery Sources instead
 * of its Source ("Read from video" on the Instagram post).
 */
export async function captureRecipeSource(
  req: PayloadRequest,
  recipeId: number,
  { sourceId }: { sourceId?: number } = {},
): Promise<CaptureSubmission> {
  const active = await requireActiveHouseholdMembership(req);
  const recipe = await req.payload.findByID({
    collection: "recipes",
    id: recipeId,
    depth: 0,
    overrideAccess: false,
    req,
  });
  const recipeSources = [recipe.source, ...(recipe.alsoSeenOn ?? [])].map((value) =>
    Number(relationshipId(value)),
  );

  if (sourceId != null && !recipeSources.includes(sourceId)) {
    throw new Error(memberMessage("capture.sourceNotOfRecipe"));
  }

  const source = await req.payload.findByID({
    collection: "sources",
    id: sourceId ?? relationshipId(recipe.source),
    depth: 0,
    overrideAccess: false,
    req,
  });

  if (!source.normalizedUrl) {
    throw new Error(memberMessage("capture.noSourceLink"));
  }

  const existingDraft = await findDraftByUrl(req, source.normalizedUrl);

  if (existingDraft) {
    return { draftId: existingDraft.id, recipeId: null };
  }

  const draft = await createUrlDraft(
    req,
    active,
    source.url ?? source.normalizedUrl,
    source.normalizedUrl,
    { recipeId: recipe.id },
  );
  return { draftId: draft.id, recipeId: null };
}

export async function retryCapture(
  req: PayloadRequest,
  draftId: number,
): Promise<CaptureDraft> {
  await requireActiveHouseholdMembership(req);
  const draft = await req.payload.findByID({
    collection: "capture-drafts",
    id: draftId,
    depth: 0,
    overrideAccess: false,
    req,
  });

  if (!draft.normalizedUrl && !draft.pastedText && !draft.photos?.length) {
    throw new Error(memberMessage("capture.nothingToReadAgain"));
  }

  const updated = await req.payload.update({
    collection: "capture-drafts",
    id: draft.id,
    data: {
      status: "processing",
      attempt: draft.attempt + 1,
      errorMessage: null,
    },
    depth: 0,
    overrideAccess: false,
    req,
  });

  if (draft.linkSearch?.rerun) {
    // A full retry reads the Source again, not only the picked page.
    await req.payload.update({
      collection: "capture-drafts",
      id: draft.id,
      data: { linkSearch: { ...draft.linkSearch, rerun: null, pickedUrl: null } },
      depth: 0,
      overrideAccess: true,
      req,
    });
  }

  await queueExtraction(req, updated);
  return updated;
}

export async function deleteCapture(
  req: PayloadRequest,
  draftId: number,
): Promise<boolean> {
  await requireActiveHouseholdMembership(req);
  await req.payload.delete({
    collection: "capture-drafts",
    id: draftId,
    overrideAccess: false,
    req,
  });

  return true;
}

/**
 * Keeps the current cached image when the image URL did not change;
 * otherwise caches the new URL (or clears the image).
 */
async function resolveImage(
  req: PayloadRequest,
  imageUrl: string | null,
  current: { imageUrl?: string | null; image?: number | { id: number } | null },
  alt: string,
): Promise<number | null> {
  if (!imageUrl) {
    return null;
  }

  if (imageUrl === current.imageUrl && current.image) {
    return typeof current.image === "object" ? current.image.id : current.image;
  }

  return cacheRemoteImage(req, imageUrl, alt);
}

/** Content without Ingredient ids: the Source snapshot holds Source wording only. */
function withoutIngredientMapping(content: RecipeContent): RecipeContent {
  return {
    ...content,
    ingredients: content.ingredients.map((row) => ({
      ...row,
      ingredient: null,
      ingredientSource: null,
    })),
  };
}

/**
 * The Capture step mapped draft rows (exact mapping and confident model
 * picks, ADR 0009). A confirmed row that the member left unchanged (same
 * line, same name) and did not map themselves keeps that Ingredient as an
 * `auto` mapping; the Recipes hook trusts it under INGREDIENT_PICKS_CONTEXT.
 */
function withDraftIngredientPicks(content: RecipeContent, draft: CaptureDraft): RecipeContent {
  const picked = new Map<string, { name: string | null; ingredient: number }>();

  for (const row of draft.ingredients ?? []) {
    const ingredient = relationshipIdOrNull(row.ingredient ?? null);

    if (ingredient !== null && row.original && !picked.has(row.original)) {
      picked.set(row.original, { name: row.name ?? null, ingredient });
    }
  }

  return {
    ...content,
    ingredients: content.ingredients.map((row) => {
      const pick = picked.get(row.original);

      return row.ingredientSource !== "member" && pick && pick.name === row.name
        ? { ...row, ingredient: pick.ingredient, ingredientSource: "auto" as const }
        : row;
    }),
  };
}

/**
 * Confirms a reviewed draft: atomically creates the immutable Source
 * snapshot (once per Source), creates the Recipe or enriches the existing
 * one in place (keeping its queue state, Cookings, and judgment), and
 * removes the draft.
 */
export async function confirmCapture(
  req: PayloadRequest,
  draftId: number,
  input: PartialRecipeContent,
  {
    addToTryQueue,
    heroPhotoId,
    sourcePage,
  }: {
    addToTryQueue: boolean;
    /** Photo Captures: the draft photo to use as the Recipe image, or none. */
    heroPhotoId?: number | null;
    /** Photo Captures: the book or magazine page(s). */
    sourcePage?: string | null;
  },
): Promise<Recipe> {
  const active = await requireActiveHouseholdMembership(req);
  const draft = await req.payload.findByID({
    collection: "capture-drafts",
    id: draftId,
    depth: 0,
    overrideAccess: false,
    showHiddenFields: true,
    req,
  });

  if (draft.status === "processing") {
    throw new Error(memberMessage("capture.stillReading"));
  }

  const content = withDraftIngredientPicks(normalizeRecipeContent(input), draft);
  // Without ingredients and steps, the Recipe is kept as a link to its Source.
  const { linkOnly } = requireSavableRecipe(content, {
    hasSourceLink: Boolean(draft.normalizedUrl),
  });
  const photoIds = (draft.photos ?? []).map((photo) =>
    typeof photo === "object" ? photo.id : photo,
  );

  // The draft image is a page photo or the member's dish photo (or a crop).
  const draftImageId = relationshipIdOrNull(draft.image);

  if (heroPhotoId != null && !photoIds.includes(heroPhotoId) && heroPhotoId !== draftImageId) {
    throw new Error(memberMessage("capture.imageNotAPhoto"));
  }

  // A video frame on a draft without an image URL is a member image too.
  const keepsMemberImage =
    draft.kind !== "photo" && !content.imageUrl && !draft.imageUrl && draftImageId != null;
  const imageId =
    draft.kind === "photo" && !content.imageUrl
      ? (heroPhotoId ?? null)
      : keepsMemberImage
        ? draftImageId
        : await resolveImage(req, content.imageUrl, draft, content.title);
  const householdId = Number(active.householdId);
  const membershipId = Number(active.membershipId);
  const ownsTransaction = await initTransaction(req);

  try {
    const urlSource = async (
      normalizedUrl: string,
      url: string | null | undefined,
      creatorHandle: string | null,
    ) =>
      (await findSourceByUrl(req, normalizedUrl)) ??
      (await req.payload.create({
        collection: "sources",
        data: {
          household: householdId,
          identityKey: `${householdId}:${normalizedUrl}`,
          normalizedUrl,
          url: url ?? normalizedUrl,
          creatorHandle,
        },
        depth: 0,
        overrideAccess: false,
        req,
      }));
    const submitted = draft.normalizedUrl
      ? await urlSource(draft.normalizedUrl, draft.sourceUrl, draft.creatorHandle ?? null)
      : // No URL: this Capture is its own, unique Source.
        await req.payload.create({
          collection: "sources",
          data: {
            household: householdId,
            kind: draft.kind === "photo" ? "photo" : "text",
            identityKey: "", // assigned by the Sources hook
            page: sourcePage?.trim() || draft.sourcePage || null,
            photos: photoIds,
          },
          depth: 0,
          overrideAccess: false,
          req,
        });
    // The post's Stored video belongs to the submitted Source.
    await handDraftVideoToSource(req, draft, submitted);
    // A linked recipe page (the creator's website) is the Recipe's Source;
    // the submitted post becomes its Discovery Source.
    const linked = draft.linkedNormalizedUrl
      ? await urlSource(draft.linkedNormalizedUrl, draft.linkedUrl, null)
      : null;
    const source = linked ?? submitted;
    const discovery = linked ? submitted : null;
    // A link-only Recipe holds no recipe data yet, so it gets no Source
    // snapshot; the snapshot is created when a later Capture finds content.
    // Content read from the post (not the linked page) is no snapshot of
    // the linked page either.
    const snapshots =
      linkOnly || (linked && !draft.linkedContent)
        ? null
        : await req.payload.count({
            collection: "source-snapshots",
            where: { source: { equals: source.id } },
            overrideAccess: false,
            req,
          });

    if (snapshots?.totalDocs === 0) {
      await req.payload.create({
        collection: "source-snapshots",
        data: {
          household: householdId,
          source: source.id,
          title: content.title,
          extractionMethod: draft.extractionMethod ?? "manual",
          content: (draft.extracted ?? withoutIngredientMapping(content)) as Record<string, unknown>,
          capturedAt: new Date().toISOString(),
        },
        depth: 0,
        overrideAccess: false,
        req,
      });
    }

    const data = {
      ...recipeContentData(content),
      // A value the member changed in review is no longer an estimate.
      estimatedFields: keptEstimates(
        recipeContentFromDoc(draft),
        content,
        estimatedFieldsFrom(draft.estimatedFields),
      ),
      estimatesCheckedAt: new Date().toISOString(),
      image: imageId,
      linkOnly,
      titleLookupStatus: "succeeded" as const,
      // The text's language as the extraction read it; a Recipe enriched
      // without one keeps its language.
      ...extractedLanguage(draft.extracted),
    };
    const existing =
      (await findRecipeBySource(req, source.id)) ??
      (discovery ? await findRecipeBySource(req, discovery.id) : undefined);
    // The folders the member chose in the review. An enriched Recipe keeps
    // the folders it is in already.
    const draftFolders = folderIds(draft.folders);
    let recipe = existing
      ? await req.payload.update({
          collection: "recipes",
          id: existing.id,
          data: {
            ...data,
            folders: folderIds([...(existing.folders ?? []), ...draftFolders]),
          },
          depth: 1,
          overrideAccess: false,
          context: INGREDIENT_PICKS_CONTEXT,
          req,
        })
      : await req.payload.create({
          collection: "recipes",
          data: {
            ...data,
            addedBy: membershipId,
            household: householdId,
            source: source.id,
            alsoSeenOn: discovery ? [discovery.id] : [],
            inTryQueue: addToTryQueue,
            judgment: "neutral",
            folders: draftFolders,
          },
          depth: 1,
          overrideAccess: false,
          context: INGREDIENT_PICKS_CONTEXT,
          req,
        });

    if (existing && discovery) {
      recipe = await placeSources(req, recipe, source.id, discovery.id);
    }
    await req.payload.delete({
      collection: "capture-drafts",
      id: draft.id,
      overrideAccess: false,
      req,
    });

    if (ownsTransaction) {
      await commitTransaction(req);
    }

    await queueRecipeTranslations(req, recipe);

    return recipe;
  } catch (error) {
    await killTransaction(req);
    throw error;
  }
}

/**
 * Makes `sourceId` the Recipe's Source and `discoveryId` one of its
 * Discovery Sources. A Recipe first saved from the post alone gets the
 * website page as its Source now; the post moves to `alsoSeenOn`. Both
 * Sources were already resolved for this Household with member access.
 */
async function placeSources(
  req: PayloadRequest,
  recipe: Recipe,
  sourceId: number,
  discoveryId: number,
): Promise<Recipe> {
  const currentSource = Number(relationshipId(recipe.source));
  const current = (recipe.alsoSeenOn ?? []).map((value) => Number(relationshipId(value)));
  const primary = currentSource === discoveryId ? sourceId : currentSource;
  const alsoSeenOn = [
    ...new Set([
      ...current,
      ...(currentSource === discoveryId ? [discoveryId] : []),
      sourceId,
      discoveryId,
    ]),
  ].filter((id) => id !== primary);

  if (primary === currentSource && alsoSeenOn.length === current.length) {
    return recipe;
  }

  return req.payload.update({
    collection: "recipes",
    id: recipe.id,
    data: { source: primary, alsoSeenOn },
    depth: 1,
    // Source fields are operator-only for direct writes; this Capture
    // operation decides them.
    overrideAccess: true,
    req,
  });
}

/** `{ language }` from a draft's extraction result, or nothing. */
function extractedLanguage(extracted: unknown): { language?: string } {
  const language =
    extracted && typeof extracted === "object" && "language" in extracted
      ? normalizeLanguageCode(extracted.language)
      : null;

  return language ? { language } : {};
}

/** Free editing of a Recipe's content; lifecycle state is untouched. */
export async function updateRecipeContent(
  req: PayloadRequest,
  recipeId: number,
  input: PartialRecipeContent,
): Promise<Recipe> {
  await requireActiveHouseholdMembership(req);
  const recipe = await req.payload.findByID({
    collection: "recipes",
    id: recipeId,
    depth: 0,
    overrideAccess: false,
    req,
  });
  const source = await req.payload.findByID({
    collection: "sources",
    id: relationshipId(recipe.source),
    depth: 0,
    overrideAccess: false,
    req,
  });
  const content = normalizeRecipeContent(input);
  // Emptied content keeps the Recipe as a link to its Source; content makes
  // a link-only Recipe a full Recipe.
  const { linkOnly } = requireSavableRecipe(content, {
    hasSourceLink: Boolean(source.normalizedUrl),
  });
  // An image without an image URL is a member photo (uploaded on the Recipe
  // or chosen at Capture review); an empty URL field keeps it. "Remove
  // image" clears it through removeRecipeImage.
  const keepsMemberImage = !content.imageUrl && !recipe.imageUrl && recipe.image != null;
  const imageId = keepsMemberImage
    ? relationshipIdOrNull(recipe.image)
    : await resolveImage(req, content.imageUrl, recipe, content.title);

  const updated = await req.payload.update({
    collection: "recipes",
    id: recipe.id,
    data: {
      ...recipeContentData(content),
      // Server rule: a field whose saved value differs from the stored one
      // is no longer an estimate.
      estimatedFields: keptEstimates(
        recipeContentFromDoc(recipe),
        content,
        estimatedFieldsFrom(recipe.estimatedFields),
      ),
      image: imageId,
      linkOnly,
    },
    depth: 1,
    overrideAccess: false,
    req,
  });
  await queueRecipeTranslations(req, updated);

  return updated;
}

/**
 * Trusted extraction write-back used by the background workflow. Skips
 * stale attempts (a retry or deletion happened meanwhile).
 */
export async function loadDraftForExtraction(
  req: PayloadRequest,
  draftId: number,
  attempt: number,
) {
  const draft = await req.payload
    .findByID({
      collection: "capture-drafts",
      id: draftId,
      depth: 0,
      overrideAccess: true,
      req,
    })
    .catch(() => null);

  if (!draft || draft.attempt !== attempt || draft.status !== "processing") {
    return null;
  }

  return draft;
}

/**
 * Runs a background change of a draft while its row is locked. Payload
 * saves the whole document it read, so without the lock a member's change
 * between that read and the save would be lost. With it, the member's
 * change waits, or it came first and `operation` reads it.
 */
export async function withLockedDraft<Result>(
  req: PayloadRequest,
  draftId: number,
  operation: () => Promise<Result>,
): Promise<Result> {
  const ownsTransaction = await initTransaction(req);

  try {
    const transactionId = await req.transactionID;
    const session = transactionId ? req.payload.db.sessions?.[transactionId] : undefined;

    if (!session) {
      throw new Error("A Capture draft write needs a database transaction.");
    }
    await (session.db as { execute: (query: unknown) => Promise<unknown> }).execute(
      sql`SELECT id FROM capture_drafts WHERE id = ${draftId} FOR UPDATE`,
    );

    const result = await operation();
    if (ownsTransaction) {
      await commitTransaction(req);
    }
    return result;
  } catch (error) {
    await killTransaction(req);
    throw error;
  }
}

/**
 * A background write to a draft, only while `attempt` is still being read.
 * Returns the draft as it was before the write, or null for a stale attempt.
 */
export async function writeDraftAttempt(
  req: PayloadRequest,
  draftId: number,
  attempt: number,
  dataFrom: (draft: CaptureDraft) => Partial<CaptureDraft>,
): Promise<CaptureDraft | null> {
  return withLockedDraft(req, draftId, async () => {
    const draft = await loadDraftForExtraction(req, draftId, attempt);

    if (draft) {
      await req.payload.update({
        collection: "capture-drafts",
        id: draftId,
        data: dataFrom(draft),
        depth: 0,
        overrideAccess: true,
        req,
      });
    }

    return draft;
  });
}

/**
 * The suggested Recipe image of a photo Capture: the member's own dish
 * photo (or crop) wins; otherwise the page photo the model recognized as a
 * picture of the dish; otherwise none.
 */
function photoDraftImage(draft: CaptureDraft, dishPhotoIndex: number | null): number | null {
  const photoIds = (draft.photos ?? []).map((photo) =>
    typeof photo === "object" ? photo.id : photo,
  );
  const current = relationshipIdOrNull(draft.image);

  if (current != null && !photoIds.includes(current)) {
    return current;
  }

  return dishPhotoIndex == null ? null : (photoIds[dishPhotoIndex] ?? null);
}

export type ExtractionResult =
  | {
      ok: true;
      content: PartialRecipeContent;
      imageId: number | null;
      method: string;
      warnings: string[];
      linkedPage?: { url: string; contentRead: boolean } | null;
      sourceCreator?: string | null;
      /** The follow-the-link search result; null clears an earlier one. */
      linkSearch?: LinkSearchData | null;
      /** Photo Captures: index of the page photo that mainly shows the dish. */
      dishPhotoIndex?: number | null;
      /** The fields of `content` that hold model estimates. */
      estimated?: EstimableField[];
      /** The language of the recipe text (ISO 639-1), when a model call said. */
      language?: string | null;
    }
  | { ok: false; errorMessage: string };

export async function completeDraftExtraction(
  req: PayloadRequest,
  draftId: number,
  attempt: number,
  result: ExtractionResult,
): Promise<void> {
  await writeDraftAttempt(req, draftId, attempt, (draft) =>
    result.ok
      ? readyDraftData(draft, result)
      : { status: "failed", errorMessage: result.errorMessage },
  );
}

function readyDraftData(
  draft: CaptureDraft,
  result: Extract<ExtractionResult, { ok: true }>,
): Partial<CaptureDraft> {
  const content = normalizeRecipeContent(result.content);
  // Pasted text read for a link draft carries no image or attribution;
  // keep what an earlier attempt read from the same Source.
  const keepImage =
    Boolean(draft.normalizedUrl) && !content.imageUrl && Boolean(draft.imageUrl);

  if (draft.normalizedUrl) {
    content.imageUrl ??= draft.imageUrl ?? null;
    content.publisher ??= draft.publisher ?? null;
    content.creatorName ??= draft.creatorName ?? null;
  }

  return {
    ...recipeContentData(content),
    title: content.title || draft.title,
    image:
      draft.kind === "photo"
        ? photoDraftImage(draft, result.dishPhotoIndex ?? null)
        : keepImage
          ? relationshipIdOrNull(draft.image)
          : result.imageId,
    status: "ready",
    errorMessage: null,
    extractionMethod: result.method,
    warnings: result.warnings,
    estimatedFields: result.estimated ?? [],
    // The Source snapshot keeps what the Source stated: no estimates and
    // no Ingredient mapping. It also keeps the text's language; the
    // Recipe gets it at confirm.
    extracted: {
      ...withoutIngredientMapping(withoutEstimates(content, result.estimated ?? [])),
      language: result.language ?? null,
    },
    ...linkedPageData(result.linkedPage ?? null),
    creatorHandle: result.sourceCreator ?? draft.creatorHandle ?? null,
    linkSearch: result.linkSearch ?? NO_LINK_SEARCH,
  };
}

const NO_LINK_SEARCH = {
  state: null,
  message: null,
  site: null,
  handle: null,
  dishName: null,
  caption: null,
  candidates: [],
  rerun: null,
  pickedUrl: null,
  fetches: null,
  durationMs: null,
};

function linkedPageData(linkedPage: { url: string; contentRead: boolean } | null) {
  return {
    linkedUrl: linkedPage?.url ?? null,
    linkedNormalizedUrl: linkedPage ? normalizeSourceUrl(linkedPage.url) : null,
    linkedContent: linkedPage?.contentRead ?? false,
  };
}
