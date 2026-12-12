import config from "@payload-config";
import { createLocalReq, getPayload } from "payload";

import {
  completeDraftExtraction,
  loadDraftForExtraction,
} from "../capture/capture-drafts";
import { extractRecipe, type RecipeExtraction } from "../extraction";
import { cacheRemoteImage } from "../media/media-storage";

/**
 * Durable steps of the Capture extraction workflow. Each step is retried
 * on unexpected errors; every write checks the draft's attempt number, so
 * a retried or stale step never overwrites a newer attempt.
 */
async function trustedReq() {
  const payload = await getPayload({ config });
  return createLocalReq({}, payload);
}

export type DraftSource = { normalizedUrl: string; url: string } | null;

export async function loadDraftSource(
  draftId: number,
  attempt: number,
): Promise<DraftSource> {
  "use step";
  const req = await trustedReq();
  const draft = await loadDraftForExtraction(req, draftId, attempt);

  if (!draft?.normalizedUrl) {
    return null;
  }

  return { normalizedUrl: draft.normalizedUrl, url: draft.sourceUrl ?? draft.normalizedUrl };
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
export async function extractSource(source: {
  normalizedUrl: string;
  url: string;
}): Promise<SourceExtraction> {
  "use step";

  try {
    return { ok: true, extraction: await extractRecipe({ kind: "url", ...source }) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (/HTTP 4\d\d|non-public|not a web page|No recipe could be read|cannot read/i.test(message)) {
      return { ok: false, errorMessage: message };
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
