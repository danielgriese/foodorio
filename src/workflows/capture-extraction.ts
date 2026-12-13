import {
  cacheDraftImage,
  extractSource,
  followCreatorLink,
  loadDraftSource,
  markDraftFailed,
  markDraftReady,
  pickDraftIngredients,
  readDraftVideo,
  rerunLinkSearch,
  storeDraftVideo,
  type FollowedExtraction,
} from "./capture-extraction-steps";

/**
 * Durable Capture extraction pipeline:
 * load draft → fetch + extract (adapter, model fallback) → follow the link
 * to the creator's website when the caption points there (own bounded
 * step) → cache image → store the post's video (optional, own bounded
 * step) → read the Recipe from the Stored video when the caption gave
 * little (optional, own step) → map the ingredient lines (exact mapping,
 * then one model pick; optional, own step) → mark the draft ready, or
 * failed with a member-readable message. A member's pick or website entry reruns only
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
    const mapped = await mapIngredients(followed.extraction);
    await markDraftReady(draftId, attempt, mapped, imageId, followed.linkSearch);
    return { status: "ready" as const };
  }

  let result;

  try {
    result = await extractSource(source);
  } catch {
    // Retries are exhausted (network or server errors at the Source).
    // Workflow code imports only steps, so this text is written out here. It
    // must stay equal to "capture.sourceUnreachable" in the English
    // server.json (tests/integration/server-messages.test.ts checks it).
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
  // The post's video, read with the post; a followed page has none.
  const video = extraction.video ?? null;
  const playback = extraction.instagramPlayback ?? null;
  const fromInstagram = extraction.adapter === "instagram";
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

  // A draft of a known Source shows its Stored video; otherwise the step
  // downloads the post's video when the adapter found one. It also records
  // whether Instagram's embed plays the post in place.
  if (video || fromInstagram) {
    try {
      await storeDraftVideo(draftId, attempt, video, playback);
    } catch {
      // The step never throws on its own; the Capture goes on without video.
    }

    // With a Stored video and little content: read the Recipe from the
    // video (optional; skipped by its own rule, never fails the Capture).
    try {
      extraction = await readDraftVideo(draftId, attempt, extraction);
    } catch {
      // The step never throws on its own; the caption result stays.
    }
  }

  extraction = await mapIngredients(extraction);
  await markDraftReady(draftId, attempt, extraction, imageId, linkSearch);

  return { status: "ready" as const };
}

/** The Ingredient mapping step; a failure keeps the extraction as it is. */
async function mapIngredients(extraction: FollowedExtraction["extraction"]) {
  try {
    return await pickDraftIngredients(extraction);
  } catch {
    // The step never throws on its own; the Capture goes on unmapped.
    return extraction;
  }
}
