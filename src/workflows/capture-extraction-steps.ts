import config from "@payload-config";
import { createLocalReq, getPayload } from "payload";

import {
  completeDraftExtraction,
  loadDraftForExtraction,
} from "../capture/capture-drafts";
import { extractRecipe, type RecipeExtraction, type SourceInput } from "../extraction";
import { cacheRemoteImage, readImageForModel } from "../media/media-storage";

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

async function toSourceInput(source: DraftSource): Promise<SourceInput> {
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

function memberMessage(message: string): string {
  if (/HTTP (401|402|403|429|451)/.test(message)) {
    return `This site blocks automated reading (${message.match(/HTTP \d+/)?.[0]}). Open the page and use the "Save to Foodorio" bookmarklet, paste the recipe text, or add a photo.`;
  }

  if (/HTTP (404|410)/.test(message)) {
    return `The page was not found (${message.match(/HTTP \d+/)?.[0]}). Check the link, or retry if the page opens in your browser.`;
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
export async function extractSource(source: DraftSource): Promise<SourceExtraction> {
  "use step";

  try {
    return { ok: true, extraction: await extractRecipe(await toSourceInput(source)) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (PERMANENT_FAILURE.test(message)) {
      return { ok: false, errorMessage: memberMessage(message) };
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

export async function markDraftReady(
  draftId: number,
  attempt: number,
  extraction: RecipeExtraction,
  imageId: number | null,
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
