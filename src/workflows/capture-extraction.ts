import {
  cacheDraftImage,
  extractSource,
  followCreatorLink,
  loadDraftSource,
  markDraftFailed,
  markDraftReady,
  rerunLinkSearch,
  type FollowedExtraction,
} from "./capture-extraction-steps";

/**
 * Durable Capture extraction pipeline:
 * load draft → fetch + extract (adapter, model fallback) → follow the link
 * to the creator's website when the caption points there (own bounded
 * step) → cache image → mark the draft ready, or failed with a
 * member-readable message. A member's pick or website entry reruns only
 * the follow-the-link step.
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

  if (source.kind === "follow") {
    const followed = await rerunLinkSearch(draftId, attempt);

    if (!followed) {
      return { status: "skipped" as const };
    }

    const imageId = await cacheDraftImage(
      followed.extraction.content.imageUrl,
      followed.extraction.content.title,
    );
    await markDraftReady(draftId, attempt, followed.extraction, imageId, followed.linkSearch);
    return { status: "ready" as const };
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

  let { extraction } = result;
  let linkSearch: FollowedExtraction["linkSearch"] | null = null;

  if (extraction.followUp) {
    try {
      const followed = await followCreatorLink(draftId, attempt, extraction);
      if (followed) {
        extraction = followed.extraction;
        linkSearch = followed.linkSearch;
      }
    } catch {
      // The step never throws on its own; a runtime failure keeps the caption.
    }
  }

  // Photo Captures start without a Recipe image: a printed page looks poor
  // as a library card. The member may pick one of the page photos.
  // Bookmarklet pages may carry the image bytes from the member's browser,
  // for image hosts that refuse Foodorio's server.
  const imageId =
    source.kind === "photos"
      ? null
      : ((await cacheDraftImage(extraction.content.imageUrl, extraction.content.title)) ??
        (source.kind === "page" ? source.suppliedImageId : null));
  await markDraftReady(draftId, attempt, extraction, imageId, linkSearch);

  return { status: "ready" as const };
}
