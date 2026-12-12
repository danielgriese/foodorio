import {
  cacheDraftImage,
  extractSource,
  loadDraftSource,
  markDraftFailed,
  markDraftReady,
} from "./capture-extraction-steps";

/**
 * Durable Capture extraction pipeline:
 * load draft → fetch + extract (adapter, model fallback) → cache image →
 * mark the draft ready, or failed with a member-readable message.
 * Started by src/capture/capture-drafts.ts through `startCaptureExtraction`.
 */
export async function captureExtractionWorkflow(
  draftId: number,
  attempt: number,
) {
  "use workflow";

  const source = await loadDraftSource(draftId, attempt);

  if (!source) {
    return { status: "skipped" as const };
  }

  let result;

  try {
    result = await extractSource(source);
  } catch {
    // Retries are exhausted (network or server errors at the Source).
    result = {
      ok: false as const,
      errorMessage: "The Source could not be reached. Retry later.",
    };
  }

  if (!result.ok) {
    await markDraftFailed(draftId, attempt, result.errorMessage);
    return { status: "failed" as const };
  }

  const { extraction } = result;

  // Photo Captures start without a Recipe image: a printed page looks poor
  // as a library card. The member may pick one of the page photos.
  // Bookmarklet pages may carry the image bytes from the member's browser,
  // for image hosts that refuse Foodorio's server.
  const imageId =
    source.kind === "photos"
      ? null
      : ((await cacheDraftImage(extraction.content.imageUrl, extraction.content.title)) ??
        (source.kind === "page" ? source.suppliedImageId : null));
  await markDraftReady(draftId, attempt, extraction, imageId);

  return { status: "ready" as const };
}
