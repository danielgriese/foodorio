import type { PayloadRequest } from "payload";

import { relationshipId, requireActiveHouseholdMembership } from "../access/household-access";
import {
  NO_VIDEO,
  videoFieldsOf,
  type StoredVideoFields,
} from "../collections/fields/video-fields";
import { readInstagramVideo } from "../extraction/adapters/instagram";
import type { SourceVideoCandidate } from "../extraction/types";
import {
  videoDownloaderFromEnv,
  type VideoDownloadCode,
  type VideoDownloader,
} from "../media/video-downloader";
import { newVideoKey, videoStorageFromEnv, type VideoStorage } from "../media/video-storage";
import type { Recipe, Source } from "../payload-types";
import { instagramEmbed, type InstagramPlayback } from "./instagram-embed";
import { fetchPublicStream, type PublicStreamResult } from "./public-fetch";

/**
 * Stored video: the video file of a public Instagram post, kept for the
 * Household's own player and for taking a frame as the Recipe image.
 *
 * Two ways to get the file, in this order (`getSourceVideo`):
 * 1. Direct: the signed `video_url` that Instagram's public embed page
 *    holds, fetched honestly through `fetchPublicStream` (same User-Agent,
 *    no login, no cookies). It streams into the video storage
 *    (src/media/video-storage.ts) without sitting in memory as a whole.
 * 2. The video download service (src/media/video-downloader.ts), only when
 *    the direct path has no video link and `needsVideoDownloader` says the
 *    page qualifies. The service writes the file into the same bucket.
 * Every failure is quiet in the Capture: it then finishes as before, with
 * Instagram's embed player or "Watch on Instagram".
 */
export const VIDEO_LIMITS = {
  /** Hard size cap. A 720p reel is about 15 MB per minute. */
  maxBytes: 80_000_000,
  /** Smaller files are no real video. */
  minBytes: 20_000,
  /** Longer videos are skipped when the embed page states the duration. */
  maxDurationSeconds: 6 * 60,
  /** One deadline for the whole download and upload. */
  timeoutMs: 90_000,
};

export type VideoDeps = {
  storage: VideoStorage | null;
  /** The video download service; null when it is not configured. */
  downloader: VideoDownloader | null;
  fetchStream: typeof fetchPublicStream;
  readVideo: typeof readInstagramVideo;
  limits: typeof VIDEO_LIMITS;
  now: () => Date;
};

export function defaultVideoDeps(): VideoDeps {
  return {
    storage: videoStorageFromEnv(),
    downloader: videoDownloaderFromEnv(),
    fetchStream: fetchPublicStream,
    readVideo: readInstagramVideo,
    limits: VIDEO_LIMITS,
    now: () => new Date(),
  };
}

const MP4_BRAND_OFFSET = 4;

/**
 * Passes the bytes through, counts them, stops past the size cap, and
 * checks that the file starts like an MP4 (`ftyp` box at byte 4).
 */
function guardedMp4(maxBytes: number) {
  let bytes = 0;
  let head = new Uint8Array(0);

  const stream = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.byteLength;

      if (bytes > maxBytes) {
        controller.error(new Error(`The video is larger than ${maxBytes} bytes.`));
        return;
      }

      if (head.length < 8) {
        const joined = new Uint8Array(head.length + chunk.byteLength);
        joined.set(head);
        joined.set(chunk, head.length);
        head = joined.slice(0, 8);

        if (
          head.length >= 8 &&
          new TextDecoder().decode(head.slice(MP4_BRAND_OFFSET, 8)) !== "ftyp"
        ) {
          controller.error(new Error("The file is not an MP4 video."));
          return;
        }
      }

      controller.enqueue(chunk);
    },
  });

  return { stream, bytes: () => bytes };
}

export type DownloadedVideo = StoredVideoFields & { videoUrl: string; videoStorageKey: string };

/**
 * Streams the MP4 at the candidate's URL into video storage. Returns the
 * fields to record, or null when anything fails (and removes a partial
 * object). Never throws.
 */
async function storeDirectVideo(
  req: PayloadRequest,
  candidate: SourceVideoCandidate,
  deps: VideoDeps,
): Promise<DownloadedVideo | null> {
  const { storage, limits } = deps;

  if (!storage) {
    return null;
  }

  if (candidate.durationSeconds != null && candidate.durationSeconds > limits.maxDurationSeconds) {
    req.payload.logger.info(`Skipped a ${Math.round(candidate.durationSeconds)} s video: too long.`);
    return null;
  }

  const key = newVideoKey();
  let response: PublicStreamResult | null = null;
  let stored = false;

  try {
    response = await deps.fetchStream(candidate.url, {
      accept: "video/mp4,video/*;q=0.8",
      maxBytes: limits.maxBytes,
      timeoutMs: limits.timeoutMs,
    });

    const contentType = response.contentType?.split(";")[0].trim().toLowerCase();

    if (contentType !== "video/mp4") {
      throw new Error(`Unexpected content type ${contentType ?? "(none)"}.`);
    }

    if (response.contentLength != null && response.contentLength > limits.maxBytes) {
      throw new Error(`The video is larger than ${limits.maxBytes} bytes.`);
    }

    const guard = guardedMp4(limits.maxBytes);
    const result = await storage.putVideo(key, response.body.pipeThrough(guard.stream), {
      contentType: "video/mp4",
      size: response.contentLength,
    });
    stored = true;
    const bytes = guard.bytes();

    if (bytes < limits.minBytes) {
      throw new Error(`The video has only ${bytes} bytes.`);
    }

    return {
      videoUrl: result.url,
      videoStorageKey: result.key,
      videoBytes: bytes,
      videoDurationSeconds: candidate.durationSeconds,
      videoFetchedAt: deps.now().toISOString(),
    };
  } catch (error) {
    await response?.body.cancel().catch(() => undefined);
    // A failed upload may leave a partial object behind.
    await storage.deleteVideo(key).catch(() => undefined);
    req.payload.logger.warn({
      msg: `Could not store a Source video${stored ? " (removed again)" : ""}.`,
      err: error,
    });
    return null;
  }
}

/**
 * THE one rule for when Foodorio asks the video download service, and with
 * which page URL. Returns null when the service is not for this page.
 *
 * Today: an Instagram post whose embed page gave no video link (playback
 * "linkOnly", usual for reels with licensed music, or unknown because the
 * page was not readable). A photo post ("notVideo") never qualifies.
 *
 * The service runs yt-dlp, which supports many more sites (recipe websites
 * that embed a video, YouTube, TikTok). To serve another Source kind later,
 * widen the service's allow-list and this function; nothing else in the
 * client or the Capture assumes Instagram.
 */
export function needsVideoDownloader(page: {
  url: string | null | undefined;
  instagramPlayback: InstagramPlayback | null | undefined;
}): string | null {
  const embed = instagramEmbed(page.url);

  if (!embed || page.instagramPlayback === "notVideo" || page.instagramPlayback === "playable") {
    return null;
  }

  return embed.postUrl;
}

/** Why no video came back: no link at all, the direct path failed, or a service code. */
export type SourceVideoFailure = "noLink" | "directFailed" | VideoDownloadCode;

export type SourceVideoResult =
  | { ok: true; video: DownloadedVideo; via: "direct" | "service" }
  | { ok: false; reason: SourceVideoFailure };

/**
 * The single path to a Source's video file, used by the Capture's video
 * step and by "Get video". The direct link first (free and fast); only
 * when there is none, the video download service, when it is configured
 * and `needsVideoDownloader` says the page qualifies. A failed direct
 * download does not fall back to the service. Never throws.
 *
 * Reading ingredients and steps from the video runs after this, in its own
 * step (src/capture/capture-video-read.ts).
 */
export async function getSourceVideo(
  req: PayloadRequest,
  page: {
    url: string | null | undefined;
    candidate: SourceVideoCandidate | null;
    instagramPlayback: InstagramPlayback | null | undefined;
  },
  deps: VideoDeps,
): Promise<SourceVideoResult> {
  if (page.candidate) {
    const video = await storeDirectVideo(req, page.candidate, deps);
    return video ? { ok: true, video, via: "direct" } : { ok: false, reason: "directFailed" };
  }

  const serviceUrl = deps.downloader ? needsVideoDownloader(page) : null;

  if (!deps.downloader || !serviceUrl) {
    return { ok: false, reason: "noLink" };
  }

  const result = await deps.downloader.downloadVideo(serviceUrl);

  if (!result.ok) {
    return { ok: false, reason: result.code };
  }

  // The service wrote the object into the bucket already; only record it.
  return {
    ok: true,
    via: "service",
    video: {
      videoUrl: result.url,
      videoStorageKey: result.key,
      videoBytes: result.bytes,
      videoDurationSeconds: result.durationSeconds,
      videoFetchedAt: deps.now().toISOString(),
    },
  };
}

export const NO_VIDEO_MESSAGE =
  "Instagram does not share the video file for this post. This is usual for reels with licensed music. The Instagram player still works.";

/** One short sentence per failure, for "Get video". */
export function sourceVideoFailureMessage(reason: SourceVideoFailure): string {
  switch (reason) {
    case "noLink":
      return NO_VIDEO_MESSAGE;
    case "login_required":
      return "This post needs a login to watch, so Foodorio cannot keep its video.";
    case "too_large":
      return "The video is larger than 80 MB, too large to keep.";
    case "too_long":
      return "The video is longer than 6 minutes, too long to keep.";
    case "not_found":
      return "The post is gone, so its video cannot be kept.";
    case "not_video":
      return "This post has no video.";
    case "busy":
      return "The video service is busy. Retry in a minute.";
    default:
      return "The video could not be stored. Retry later.";
  }
}

/** Deletes a stored file unless a Source or Capture draft still uses it. Best effort. */
export async function releaseVideo(
  req: PayloadRequest,
  key: string | null | undefined,
  storage: VideoStorage | null = videoStorageFromEnv(),
): Promise<void> {
  if (!key || !storage) {
    return;
  }

  try {
    const where = { videoStorageKey: { equals: key } };
    const [sources, drafts] = await Promise.all([
      req.payload.count({ collection: "sources", where, overrideAccess: true, req }),
      req.payload.count({ collection: "capture-drafts", where, overrideAccess: true, req }),
    ]);

    if (sources.totalDocs + drafts.totalDocs === 0) {
      await storage.deleteVideo(key);
    }
  } catch (error) {
    req.payload.logger.warn({ msg: `Could not delete stored video ${key}.`, err: error });
  }
}

async function sourceForDraft(req: PayloadRequest, householdId: number, normalizedUrl: string) {
  const sources = await req.payload.find({
    collection: "sources",
    where: {
      and: [{ household: { equals: householdId } }, { normalizedUrl: { equals: normalizedUrl } }],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  });
  return sources.docs[0] ?? null;
}

export type CaptureVideoOutcome = "stored" | "kept" | "none" | "failed" | "stale";

/**
 * The Capture workflow's video step. A draft attempt that is still
 * processing gets the post's video:
 * - the draft already has one (a retried attempt): kept;
 * - its Source exists and has one ("Capture again"): the draft shows that
 *   file, nothing is downloaded;
 * - otherwise the file is fetched once (`getSourceVideo`: the direct link,
 *   else the video download service). It goes on the existing Source (and
 *   the draft shows it), or on the draft, which hands it to its Source on
 *   confirm.
 * Never throws; every failure leaves the draft without a video.
 */
export async function storeCaptureVideo(
  req: PayloadRequest,
  draftId: number,
  attempt: number,
  candidate: SourceVideoCandidate | null,
  deps: VideoDeps = defaultVideoDeps(),
): Promise<CaptureVideoOutcome> {
  const { loadDraftForExtraction } = await import("../capture/capture-drafts");

  try {
    const draft = await loadDraftForExtraction(req, draftId, attempt);

    if (!draft) {
      return "stale";
    }

    if (draft.videoStorageKey) {
      return "kept";
    }

    const householdId = Number(relationshipId(draft.household));
    const source = draft.normalizedUrl
      ? await sourceForDraft(req, householdId, draft.normalizedUrl)
      : null;

    if (source?.videoStorageKey) {
      await writeDraftVideo(req, draftId, videoFieldsOf(source));
      return "kept";
    }

    const result = await getSourceVideo(
      req,
      {
        url: draft.normalizedUrl ?? draft.sourceUrl,
        candidate,
        // Recorded by `recordCapturePlayback` just before this step.
        instagramPlayback: draft.instagramPlayback,
      },
      deps,
    );

    if (!result.ok) {
      return result.reason === "noLink" ? "none" : "failed";
    }

    const { video } = result;

    // The member may have retried or deleted the draft meanwhile.
    if (!(await loadDraftForExtraction(req, draftId, attempt))) {
      await deps.storage?.deleteVideo(video.videoStorageKey).catch(() => undefined);
      return "stale";
    }

    if (source) {
      await writeSourceVideo(req, source.id, video);
    }
    await writeDraftVideo(req, draftId, video);
    return "stored";
  } catch (error) {
    req.payload.logger.warn({ msg: `Video step failed for Capture draft ${draftId}.`, err: error });
    return "failed";
  }
}

/**
 * The Capture's playback fact (whether the post's embed plays in place),
 * read from the embed page the adapter already fetched. It goes on the
 * draft and, when the Source exists already ("Capture again"), on the
 * Source too. Unknown (null) changes nothing. Never throws.
 */
export async function recordCapturePlayback(
  req: PayloadRequest,
  draftId: number,
  attempt: number,
  playback: InstagramPlayback | null,
): Promise<void> {
  if (!playback) {
    return;
  }

  const { loadDraftForExtraction } = await import("../capture/capture-drafts");

  try {
    const draft = await loadDraftForExtraction(req, draftId, attempt);

    if (!draft) {
      return;
    }

    await req.payload.update({
      collection: "capture-drafts",
      id: draftId,
      data: { instagramPlayback: playback },
      depth: 0,
      overrideAccess: true,
      req,
    });

    const source = draft.normalizedUrl
      ? await sourceForDraft(req, Number(relationshipId(draft.household)), draft.normalizedUrl)
      : null;

    if (source && source.instagramPlayback !== playback) {
      await writeSourcePlayback(req, source.id, playback);
    }
  } catch (error) {
    req.payload.logger.warn({ msg: `Could not record playback for Capture draft ${draftId}.`, err: error });
  }
}

async function writeSourcePlayback(req: PayloadRequest, sourceId: number, playback: InstagramPlayback) {
  await req.payload.update({
    collection: "sources",
    id: sourceId,
    data: { instagramPlayback: playback },
    depth: 0,
    overrideAccess: true,
    req,
  });
}

async function writeDraftVideo(req: PayloadRequest, draftId: number, video: StoredVideoFields) {
  await req.payload.update({
    collection: "capture-drafts",
    id: draftId,
    data: video,
    depth: 0,
    overrideAccess: true,
    req,
  });
}

async function writeSourceVideo(req: PayloadRequest, sourceId: number, video: StoredVideoFields) {
  await req.payload.update({
    collection: "sources",
    id: sourceId,
    data: video,
    depth: 0,
    overrideAccess: true,
    req,
  });
}

/**
 * Confirm: the draft's video goes to the submitted Source (the Instagram
 * post), unless that Source has one already. The draft's own file is then
 * released when the draft is deleted. The draft's playback fact is newer
 * than the Source's, so it replaces it. A video read on the draft marks
 * the Source as read.
 */
export async function handDraftVideoToSource(
  req: PayloadRequest,
  draft: Partial<StoredVideoFields> & Pick<Source, "instagramPlayback" | "videoReadAt">,
  source: Pick<Source, "id" | "videoStorageKey" | "instagramPlayback" | "videoReadAt">,
): Promise<void> {
  if (draft.instagramPlayback && draft.instagramPlayback !== source.instagramPlayback) {
    await writeSourcePlayback(req, source.id, draft.instagramPlayback);
  }

  // The video was read on the draft: the Source counts as read.
  if (draft.videoReadAt && !source.videoReadAt) {
    await req.payload.update({
      collection: "sources",
      id: source.id,
      data: { videoReadAt: draft.videoReadAt },
      depth: 0,
      overrideAccess: true,
      req,
    });
  }

  if (!draft.videoStorageKey || source.videoStorageKey) {
    return;
  }

  await writeSourceVideo(req, source.id, videoFieldsOf(draft));
}

/** The Recipe's Source first, then its Discovery Sources. */
function recipeSourceIds(recipe: Pick<Recipe, "source" | "alsoSeenOn">): number[] {
  return [recipe.source, ...(recipe.alsoSeenOn ?? [])].map((value) =>
    Number(relationshipId(value)),
  );
}

/**
 * The Recipe (member access) and its Instagram Sources in Recipe order.
 * Throws when the member may not read the Recipe.
 */
async function recipeInstagramSources(req: PayloadRequest, recipeId: number) {
  await requireActiveHouseholdMembership(req);
  const recipe = await req.payload.findByID({
    collection: "recipes",
    id: recipeId,
    depth: 0,
    overrideAccess: false,
    req,
  });
  const sources = await req.payload.find({
    collection: "sources",
    where: { id: { in: recipeSourceIds(recipe) } },
    limit: 20,
    depth: 0,
    overrideAccess: false,
    req,
  });
  const instagram = recipeSourceIds(recipe)
    .map((id) => sources.docs.find((source) => source.id === id))
    .filter((source): source is Source =>
      Boolean(source && instagramEmbed(source.normalizedUrl ?? source.url)),
    );

  return { recipe, instagram };
}

function recipeForMember(req: PayloadRequest, recipeId: number) {
  return req.payload.findByID({
    collection: "recipes",
    id: recipeId,
    depth: 1,
    overrideAccess: false,
    req,
  });
}

/**
 * "Get video" on a Recipe: stores the video of its first Instagram Source
 * that has none yet, so a Recipe saved before videos were kept gets one
 * without a full Capture again. Same path as the Capture
 * (`getSourceVideo`), so a "linkOnly" post gets its video from the video
 * download service when that is configured. Acts for the requesting member
 * (access control on); the video fields are written by this trusted
 * operation. Records the playback fact the page shows, then throws a
 * member-readable error when no video comes back.
 */
export async function fetchRecipeVideo(
  req: PayloadRequest,
  recipeId: number,
  deps: VideoDeps = defaultVideoDeps(),
): Promise<Recipe> {
  const { recipe, instagram } = await recipeInstagramSources(req, recipeId);

  if (instagram.length === 0) {
    throw new Error("This Recipe has no Instagram post.");
  }

  const source = instagram.find((candidate) => !candidate.videoStorageKey);

  if (source) {
    if (!deps.storage) {
      throw new Error("No video storage is set up for this Foodorio.");
    }

    let read: Awaited<ReturnType<VideoDeps["readVideo"]>> = null;
    try {
      read = await deps.readVideo(source.normalizedUrl ?? source.url ?? "");
    } catch (error) {
      console.warn(
        `[instagram-video] page fetch failed. source=${source.id} ` +
          `error=${error instanceof Error ? error.message : String(error)}`,
      );
      throw new Error("Instagram could not be reached. Retry later.");
    }

    if (read?.playback && read.playback !== source.instagramPlayback) {
      await writeSourcePlayback(req, source.id, read.playback);
    }

    const result = await getSourceVideo(
      req,
      {
        url: source.normalizedUrl ?? source.url,
        candidate: read?.video ?? null,
        instagramPlayback: read?.playback ?? source.instagramPlayback,
      },
      deps,
    );

    if (!result.ok) {
      throw new Error(sourceVideoFailureMessage(result.reason));
    }

    await writeSourceVideo(req, source.id, result.video);
  }

  return recipeForMember(req, recipe.id);
}

/**
 * The playback check of an older Recipe: when the Instagram Source its
 * player uses (the first with a Stored video, else the first) has no
 * playback fact yet, reads the embed page once and records it. Makes no
 * request when the fact is known or a Stored video plays. A failed read
 * leaves the fact unknown and is not an error.
 */
export async function checkInstagramPlayback(
  req: PayloadRequest,
  recipeId: number,
  deps: Pick<VideoDeps, "readVideo"> = defaultVideoDeps(),
): Promise<Recipe> {
  const { recipe, instagram } = await recipeInstagramSources(req, recipeId);
  const played = instagram.find((source) => source.videoStorageKey) ?? instagram[0];

  if (played && !played.videoStorageKey && !played.instagramPlayback) {
    try {
      const read = await deps.readVideo(played.normalizedUrl ?? played.url ?? "");

      if (read?.playback) {
        await writeSourcePlayback(req, played.id, read.playback);
      }
    } catch (error) {
      console.warn(
        `[instagram-video] playback check failed. source=${played.id} ` +
          `error=${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  return recipeForMember(req, recipe.id);
}

/**
 * Recipe deletion: its Sources stay, but their stored videos go (best
 * effort). Runs after the Recipe row is gone.
 */
export async function releaseRecipeVideos(
  req: PayloadRequest,
  recipe: Pick<Recipe, "source" | "alsoSeenOn">,
): Promise<void> {
  try {
    const sources = await req.payload.find({
      collection: "sources",
      where: {
        and: [{ id: { in: recipeSourceIds(recipe) } }, { videoStorageKey: { exists: true } }],
      },
      limit: 20,
      depth: 0,
      overrideAccess: true,
      req,
    });

    for (const source of sources.docs) {
      await writeSourceVideo(req, source.id, NO_VIDEO);
      await releaseVideo(req, source.videoStorageKey);
    }
  } catch (error) {
    req.payload.logger.warn({ msg: "Could not release the videos of a deleted Recipe.", err: error });
  }
}
