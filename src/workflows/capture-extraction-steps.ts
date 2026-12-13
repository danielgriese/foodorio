import config from "@payload-config";
import { createLocalReq, getPayload } from "payload";

import {
  completeDraftExtraction,
  loadDraftForExtraction,
} from "../capture/capture-drafts";
import { pickCaptureIngredients } from "../capture/capture-ingredient-pick";
import { readCaptureVideo } from "../capture/capture-video-read";
import {
  LINK_SEARCH_FAILED_MESSAGE,
  searchCreatorRecipe,
  type LinkSearchData,
} from "../capture/link-search";
import { recipeContentFromDoc } from "../collections/fields/recipe-content-fields";
import { normalizeRecipeContent, type PartialRecipeContent } from "../recipes/recipe-content";
import {
  applyEstimates,
  estimatedFieldsFrom,
  pickEstimates,
} from "../recipes/recipe-estimates";
import {
  extractRecipe,
  type RecipeExtraction,
  type SourceInput,
  type SourceVideoCandidate,
} from "../extraction";
import { cacheRemoteImage, readImageForModel } from "../media/media-storage";
import type { InstagramPlayback } from "../sources/instagram-embed";
import {
  recordCapturePlayback,
  storeCaptureVideo,
  type CaptureVideoOutcome,
} from "../sources/source-video";
import { memberMessage } from "../i18n/server-messages";

/**
 * Durable steps of the Capture extraction workflow. Each step is retried
 * on unexpected errors; every write checks the draft's attempt number, so
 * a retried or stale step never overwrites a newer attempt.
 */
async function trustedReq() {
  const payload = await getPayload({ config });
  return createLocalReq({}, payload);
}

/** What to read for one draft attempt; photos travel as Media ids. */
export type DraftSource =
  /** The member picked a candidate page or entered the creator's website. */
  | { kind: "follow" }
  | { kind: "url"; normalizedUrl: string; url: string }
  | { kind: "text"; text: string; url: string | null }
  | { kind: "photos"; mediaIds: number[] }
  /** Page HTML from the member's browser; loaded inside the extract step. */
  | {
      kind: "page";
      draftId: number;
      normalizedUrl: string;
      url: string;
      /** Image the member's browser supplied; used when caching the URL fails. */
      suppliedImageId: number | null;
    };

export async function loadDraftSource(
  draftId: number,
  attempt: number,
): Promise<DraftSource | null> {
  "use step";
  const req = await trustedReq();
  const draft = await loadDraftForExtraction(req, draftId, attempt);

  if (!draft) {
    return null;
  }

  if (draft.kind === "url" && draft.linkSearch?.rerun) {
    return { kind: "follow" };
  }

  if (draft.kind === "photo") {
    const mediaIds = (draft.photos ?? []).map((photo) =>
      typeof photo === "object" ? photo.id : photo,
    );
    return mediaIds.length > 0 ? { kind: "photos", mediaIds } : null;
  }

  if (draft.kind === "page" && draft.normalizedUrl) {
    return {
      kind: "page",
      draftId: draft.id,
      normalizedUrl: draft.normalizedUrl,
      url: draft.sourceUrl ?? draft.normalizedUrl,
      suppliedImageId:
        typeof draft.suppliedImage === "object"
          ? (draft.suppliedImage?.id ?? null)
          : (draft.suppliedImage ?? null),
    };
  }

  if (draft.kind === "text" && draft.pastedText) {
    return { kind: "text", text: draft.pastedText, url: draft.sourceUrl ?? null };
  }

  return draft.normalizedUrl
    ? {
        kind: "url",
        normalizedUrl: draft.normalizedUrl,
        url: draft.sourceUrl ?? draft.normalizedUrl,
      }
    : null;
}

async function toSourceInput(
  source: Exclude<DraftSource, { kind: "follow" }>,
): Promise<SourceInput> {
  if (source.kind === "url" || source.kind === "text") {
    return source;
  }

  const req = await trustedReq();

  if (source.kind === "page") {
    const draft = await req.payload.findByID({
      collection: "capture-drafts",
      id: source.draftId,
      depth: 0,
      overrideAccess: true,
      showHiddenFields: true,
      req,
    });
    return {
      kind: "page",
      url: source.url,
      normalizedUrl: source.normalizedUrl,
      html: draft.pageHtml ?? "",
    };
  }

  const images = [];
  for (const mediaId of source.mediaIds) {
    images.push(await readImageForModel(req, mediaId));
  }
  return { kind: "images", images };
}

const PERMANENT_FAILURE =
  /HTTP 4\d\d|non-public|not a web page|No recipe|cannot read|Paste|signed-in|not an? (Instagram|Cookidoo)|at least one photo/i;

/** The member-readable message of a permanent failure (the HTTP status decides). */
function failureMessage(message: string): string {
  const status = message.match(/HTTP (\d+)/)?.[1] ?? "";

  if (/HTTP (401|402|403|429|451)/.test(message)) {
    return memberMessage("capture.siteBlocks", { status });
  }

  if (/HTTP (404|410)/.test(message)) {
    return memberMessage("capture.pageNotFound", { status });
  }

  return message;
}

export type SourceExtraction =
  | { ok: true; extraction: RecipeExtraction }
  | { ok: false; errorMessage: string };

/**
 * Fetch the Source and run the matching adapter (with model fallback).
 * Permanent failures (blocked, not found, not a recipe page) are returned,
 * not thrown, so the member-readable message reaches the draft intact.
 * Other errors are thrown and retried by the step runtime.
 */
export async function extractSource(
  source: Exclude<DraftSource, { kind: "follow" }>,
): Promise<SourceExtraction> {
  "use step";

  try {
    return { ok: true, extraction: await extractRecipe(await toSourceInput(source)) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (PERMANENT_FAILURE.test(message)) {
      return { ok: false, errorMessage: failureMessage(message) };
    }

    throw error;
  }
}
extractSource.maxRetries = 2;

export async function cacheDraftImage(
  imageUrl: string | null,
  title: string,
): Promise<number | null> {
  "use step";
  const req = await trustedReq();
  return cacheRemoteImage(req, imageUrl, title);
}

/**
 * Optional: record whether the post's embed plays in place, then store the
 * post's video file (Instagram). Bounded by a size cap and a deadline,
 * never throws to the workflow, and retried at most once. Every failure
 * leaves the draft without a video; the Capture finishes as before.
 */
export async function storeDraftVideo(
  draftId: number,
  attempt: number,
  video: SourceVideoCandidate | null,
  playback: InstagramPlayback | null = null,
): Promise<CaptureVideoOutcome> {
  "use step";
  const req = await trustedReq();
  await recordCapturePlayback(req, draftId, attempt, playback);
  return storeCaptureVideo(req, draftId, attempt, video);
}
storeDraftVideo.maxRetries = 1;

/**
 * Optional: read the Recipe from the Stored video with the video model,
 * when the caption gave no ingredients or no steps (rule:
 * `videoReadDecision`). Never retried, so one Capture makes at most one
 * model call; never throws to the workflow. Returns the extraction to mark
 * ready: the caption result, or the caption result filled from the video.
 */
export async function readDraftVideo(
  draftId: number,
  attempt: number,
  extraction: RecipeExtraction,
): Promise<RecipeExtraction> {
  "use step";
  const req = await trustedReq();
  const result = await readCaptureVideo(req, draftId, attempt, extraction);
  return result.extraction;
}
readDraftVideo.maxRetries = 0;

/**
 * Optional: map the draft's ingredient lines (exact mapping, then one
 * model call for the rest). Never retried, so one Capture makes at most
 * one pick call; never throws to the workflow. Returns the extraction with
 * the confident picks on its rows, or unchanged.
 */
export async function pickDraftIngredients(
  extraction: RecipeExtraction,
): Promise<RecipeExtraction> {
  "use step";
  const req = await trustedReq();
  return pickCaptureIngredients(req, extraction);
}
pickDraftIngredients.maxRetries = 0;

export type FollowedExtraction = {
  extraction: RecipeExtraction;
  linkSearch: LinkSearchData;
};

/**
 * Follow the link: search the creator's website for the Recipe the caption
 * points to. Bounded (8 fetches, 45 s) and never retried, so one run never
 * exceeds the budget; any failure keeps the caption result.
 */
export async function followCreatorLink(
  draftId: number,
  attempt: number,
  extraction: RecipeExtraction,
): Promise<FollowedExtraction | null> {
  "use step";
  const req = await trustedReq();
  const draft = await loadDraftForExtraction(req, draftId, attempt);

  if (!draft || !extraction.followUp) {
    return null;
  }

  return searchCreatorRecipe(req, {
    householdId: relationshipIdOf(draft.household),
    base: extraction,
    followUp: extraction.followUp,
  });
}
followCreatorLink.maxRetries = 0;

/**
 * The member picked a candidate page or entered the creator's website: run
 * the search again from the caption result stored on the draft.
 */
export async function rerunLinkSearch(
  draftId: number,
  attempt: number,
): Promise<FollowedExtraction | null> {
  "use step";
  const req = await trustedReq();
  const draft = await loadDraftForExtraction(req, draftId, attempt);
  const search = draft?.linkSearch;

  if (!draft || !search?.rerun || !search.caption) {
    return null;
  }

  // `extracted` holds the Source values only; the draft keeps the estimates.
  const restored = applyEstimates(
    normalizeRecipeContent((draft.extracted ?? { title: draft.title }) as PartialRecipeContent),
    pickEstimates(recipeContentFromDoc(draft), estimatedFieldsFrom(draft.estimatedFields)),
  );
  const base: RecipeExtraction = {
    adapter: "instagram",
    content: restored.content,
    estimated: restored.estimated,
    method: draft.extractionMethod ?? "page-metadata",
    warnings: draft.warnings ?? [],
    sourceCreator: draft.creatorHandle ?? null,
  };

  try {
    return await searchCreatorRecipe(req, {
      householdId: relationshipIdOf(draft.household),
      base,
      followUp: { caption: search.caption, handle: search.handle ?? null, dishName: search.dishName ?? null },
      pickedUrl: search.rerun === "pick" ? (search.pickedUrl ?? null) : null,
      memberUrl: search.rerun === "search" ? (search.pickedUrl ?? null) : null,
      otherCandidates: (search.candidates ?? []).map((candidate) => ({
        url: candidate.url,
        title: candidate.title ?? candidate.url,
      })),
    });
  } catch {
    return {
      extraction: base,
      linkSearch: {
        state: "failed",
        message: LINK_SEARCH_FAILED_MESSAGE,
        site: search.site ?? null,
        handle: search.handle ?? null,
        dishName: search.dishName ?? null,
        caption: search.caption,
        candidates: [],
        rerun: null,
        pickedUrl: null,
        fetches: 0,
        durationMs: 0,
      },
    };
  }
}
rerunLinkSearch.maxRetries = 0;

function relationshipIdOf(value: number | { id: number }): number {
  return typeof value === "object" ? value.id : value;
}

export async function markDraftReady(
  draftId: number,
  attempt: number,
  extraction: RecipeExtraction,
  imageId: number | null,
  linkSearch: LinkSearchData | null = null,
): Promise<void> {
  "use step";
  const req = await trustedReq();
  await completeDraftExtraction(req, draftId, attempt, {
    ok: true,
    content: extraction.content,
    imageId,
    method: extraction.method,
    warnings: extraction.warnings,
    linkedPage: extraction.linkedPage ?? null,
    sourceCreator: extraction.sourceCreator ?? null,
    linkSearch,
    dishPhotoIndex: extraction.dishPhotoIndex ?? null,
    estimated: extraction.estimated,
    language: extraction.language ?? null,
  });
}

export async function markDraftFailed(
  draftId: number,
  attempt: number,
  errorMessage: string,
): Promise<void> {
  "use step";
  const req = await trustedReq();
  await completeDraftExtraction(req, draftId, attempt, {
    ok: false,
    errorMessage,
  });
}
