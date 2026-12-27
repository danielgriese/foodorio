import { randomUUID } from "node:crypto";
import {
  commitTransaction,
  initTransaction,
  killTransaction,
  type PayloadRequest,
} from "payload";

import {
  requireActiveHouseholdMembership,
  type ActiveHouseholdMembership,
} from "../access/household-access";
import { recipeContentData } from "../collections/fields/recipe-content-fields";
import {
  cacheRemoteImage,
  storeMemberPhoto,
  storeSuppliedImage,
  type MemberPhotoUpload,
} from "../media/media-storage";
import type { CaptureDraft, Recipe } from "../payload-types";
import { queueRecipeTranslations } from "../recipes/automatic-translation";
import {
  normalizeRecipeContent,
  type PartialRecipeContent,
} from "../recipes/recipe-content";
import { requireSavableRecipe } from "../recipes/recipe-savability";
import { PAGE_HTML_BUDGET_BYTES } from "./page-capture-budget";
import { normalizeSourceUrl } from "../sources/source-url";
import { requireLinkFromText } from "./shared-url";
import { queueExtraction, submitCapture, type CaptureSubmission } from "./capture-drafts";
import { memberMessage } from "../i18n/server-messages";

/**
 * Capture inputs beyond a plain link: pasted recipe text (with an optional
 * Source URL), photos of printed pages, and Recipes written by hand. Text
 * and photo Captures reuse the Capture draft + durable extraction flow of
 * ./capture-drafts.ts; a hand-written Recipe skips the draft.
 */
export const MAX_CAPTURE_PHOTOS = 8;
const MAX_PASTED_TEXT_CHARS = 60_000;

function cleanPastedText(text: string): string {
  const cleaned = text.trim().slice(0, MAX_PASTED_TEXT_CHARS);

  if (cleaned.length < 20) {
    throw new Error(memberMessage("capture.pasteFullText"));
  }

  return cleaned;
}

function uniqueDraftKey(active: ActiveHouseholdMembership): string {
  return `${active.householdId}:draft:${randomUUID()}`;
}

async function restartWithText(
  req: PayloadRequest,
  draft: CaptureDraft,
  text: string,
): Promise<CaptureDraft> {
  const updated = await req.payload.update({
    collection: "capture-drafts",
    id: draft.id,
    data: {
      kind: "text",
      pastedText: text,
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

/**
 * Pasted recipe text. With a Source URL the usual Source uniqueness applies
 * (a known Recipe opens; an open draft for that URL is read again from the
 * text); without one, the text becomes its own Source.
 */
export async function submitTextCapture(
  req: PayloadRequest,
  text: string,
  url?: string | null,
): Promise<CaptureSubmission> {
  const active = await requireActiveHouseholdMembership(req);
  const pastedText = cleanPastedText(text);
  const sourceUrl = url?.trim() ? requireLinkFromText(url) : null;
  const normalizedUrl = sourceUrl ? normalizeSourceUrl(sourceUrl) : null;

  if (sourceUrl && normalizedUrl) {
    // Reuses the link flow's lookups; a new draft is turned into a text draft.
    const submission = await submitCapture(req, sourceUrl);

    if (submission.recipeId) {
      return submission;
    }

    const draft = await req.payload.findByID({
      collection: "capture-drafts",
      id: submission.draftId!,
      depth: 0,
      overrideAccess: false,
      req,
    });
    await restartWithText(req, draft, pastedText);
    return submission;
  }

  const draft = await req.payload.create({
    collection: "capture-drafts",
    data: {
      household: Number(active.householdId),
      createdBy: Number(active.membershipId),
      kind: "text",
      status: "processing",
      pastedText,
      identityKey: uniqueDraftKey(active),
      attempt: 1,
      title: "Pasted recipe",
    },
    depth: 0,
    overrideAccess: false,
    req,
  });

  await queueExtraction(req, draft);
  return { draftId: draft.id, recipeId: null };
}

export const MAX_PAGE_HTML_CHARS = PAGE_HTML_BUDGET_BYTES;

/**
 * A recipe page as the member's own browser loaded it (bookmarklet). The
 * URL stays the Source; extraction reads the supplied HTML instead of
 * fetching, so sites that block Foodorio's server still work.
 */
export async function submitPageCapture(
  req: PayloadRequest,
  url: string,
  html: string,
  /** The page's recipe image as the member's browser loaded it. */
  image?: { dataUrl: string; url: string | null } | null,
): Promise<CaptureSubmission> {
  await requireActiveHouseholdMembership(req);
  const pageHtml = html.slice(0, MAX_PAGE_HTML_CHARS);

  if (pageHtml.trim().length < 50) {
    throw new Error(memberMessage("capture.pageEmpty"));
  }

  const submission = await submitCapture(req, url);

  if (submission.recipeId) {
    return submission;
  }

  const draft = await req.payload.findByID({
    collection: "capture-drafts",
    id: submission.draftId!,
    depth: 0,
    overrideAccess: false,
    req,
  });
  const suppliedImage = image?.dataUrl
    ? await storeSuppliedImage(req, image.dataUrl, image.url, null)
    : null;
  const updated = await req.payload.update({
    collection: "capture-drafts",
    id: draft.id,
    data: {
      kind: "page",
      pageHtml,
      suppliedImage,
      pastedText: null,
      status: "processing",
      attempt: draft.attempt + 1,
      errorMessage: null,
    },
    depth: 0,
    overrideAccess: false,
    req,
  });

  await queueExtraction(req, updated);
  return submission;
}

/** "Paste the recipe text instead" for a draft whose link could not be read. */
export async function providePastedText(
  req: PayloadRequest,
  draftId: number,
  text: string,
): Promise<CaptureDraft> {
  await requireActiveHouseholdMembership(req);
  const draft = await req.payload.findByID({
    collection: "capture-drafts",
    id: draftId,
    depth: 0,
    overrideAccess: false,
    req,
  });

  if (draft.kind === "photo") {
    throw new Error(memberMessage("capture.photoCaptureNoText"));
  }

  return restartWithText(req, draft, cleanPastedText(text));
}

/**
 * Photos of printed book or magazine pages (in page order). Each photo is
 * downscaled and stored as Media; the draft is read by a vision model. An
 * optional dish photo (the picture in the book, or the cooked dish) becomes
 * the suggested Recipe image and is not read as a page.
 */
export async function submitPhotoCapture(
  req: PayloadRequest,
  photos: MemberPhotoUpload[],
  dishPhoto?: MemberPhotoUpload | null,
): Promise<CaptureSubmission> {
  const active = await requireActiveHouseholdMembership(req);

  if (photos.length === 0) {
    throw new Error(memberMessage("capture.photosMissing"));
  }

  if (photos.length > MAX_CAPTURE_PHOTOS) {
    throw new Error(memberMessage("capture.photosTooMany", { max: MAX_CAPTURE_PHOTOS }));
  }

  const photoIds: number[] = [];
  for (const [index, photo] of photos.entries()) {
    photoIds.push(await storeMemberPhoto(req, photo, `Recipe page ${index + 1}`));
  }
  const dishPhotoId = dishPhoto ? await storeMemberPhoto(req, dishPhoto, "Dish photo") : null;

  const draft = await req.payload.create({
    collection: "capture-drafts",
    data: {
      household: Number(active.householdId),
      createdBy: Number(active.membershipId),
      kind: "photo",
      status: "processing",
      photos: photoIds,
      // Only a dish photo is preset; extraction may suggest a page photo.
      image: dishPhotoId,
      identityKey: uniqueDraftKey(active),
      attempt: 1,
      title: "Photographed recipe",
    },
    depth: 0,
    overrideAccess: false,
    req,
  });

  await queueExtraction(req, draft);
  return { draftId: draft.id, recipeId: null };
}

/**
 * Capture review of a photo Capture: a dish photo taken now, or a crop of a
 * page photo. It becomes the draft image (the suggested Recipe image); the
 * pages stay as they are. Returns the new Media id.
 */
export async function setCaptureDishPhoto(
  req: PayloadRequest,
  draftId: number,
  photo: MemberPhotoUpload,
): Promise<number> {
  await requireActiveHouseholdMembership(req);
  // Access control limits this to drafts of the member's own Household.
  const draft = await req.payload.findByID({
    collection: "capture-drafts",
    id: draftId,
    depth: 0,
    overrideAccess: false,
    req,
  });

  // A photo Capture takes a dish photo; a Capture with a Stored video
  // takes a frame of it ("Use this frame as Recipe image").
  if (draft.kind !== "photo" && !draft.videoStorageKey) {
    throw new Error(memberMessage("capture.dishPhotoOnlyForPhotos"));
  }

  const mediaId = await storeMemberPhoto(
    req,
    photo,
    draft.kind === "photo" ? "Dish photo" : (draft.title ?? "Video frame"),
  );
  await req.payload.update({
    collection: "capture-drafts",
    id: draft.id,
    // A frame keeps the draft's image URL, so confirm keeps this image
    // (src/capture/capture-drafts.ts, resolveImage).
    data: { image: mediaId },
    depth: 0,
    overrideAccess: false,
    req,
  });

  return mediaId;
}

/** A Recipe written by hand: its own Source, no Capture draft. */
export async function createManualRecipe(
  req: PayloadRequest,
  input: PartialRecipeContent,
  { addToTryQueue }: { addToTryQueue: boolean },
): Promise<Recipe> {
  const active = await requireActiveHouseholdMembership(req);
  const content = normalizeRecipeContent(input);
  // A written Recipe has no Source link, so it needs ingredients or steps.
  requireSavableRecipe(content, { hasSourceLink: false });

  const householdId = Number(active.householdId);
  const imageId = await cacheRemoteImage(req, content.imageUrl, content.title);
  const ownsTransaction = await initTransaction(req);

  try {
    const source = await req.payload.create({
      collection: "sources",
      data: { household: householdId, kind: "manual", identityKey: "" },
      depth: 0,
      overrideAccess: false,
      req,
    });
    const recipe = await req.payload.create({
      collection: "recipes",
      data: {
        ...recipeContentData(content),
        // A written Recipe holds the member's own values; nothing is estimated.
        estimatesCheckedAt: new Date().toISOString(),
        image: imageId,
        linkOnly: false,
        titleLookupStatus: "succeeded",
        addedBy: Number(active.membershipId),
        household: householdId,
        source: source.id,
        inTryQueue: addToTryQueue,
        judgment: "neutral",
      },
      depth: 1,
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
