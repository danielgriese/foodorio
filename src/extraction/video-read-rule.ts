import { isModelConfigured } from "./models";

/**
 * THE one rule for when Foodorio reads a Recipe from a Stored video with
 * the video model (./video-reader.ts). Pure, so the Recipe page can use it
 * to show "Read from video", and the Capture step and the server action
 * use it to decide.
 *
 * Read only when all hold:
 * - the feature is on (`GOOGLE_GENERATIVE_AI_API_KEY` is set);
 * - the Source has a Stored video;
 * - the video is at most 3 minutes long. When the duration is unknown,
 *   the file size stands in for it: at most 45 MB (a 720p reel is about
 *   15 MB per minute);
 * - the draft or Recipe has no Ingredients or no steps;
 * - this Source was not read before (`videoReadAt` is empty).
 */
export const VIDEO_READ_LIMITS = {
  maxDurationSeconds: 3 * 60,
  /** Stands in for the duration cap when the duration is unknown. */
  maxBytesWithoutDuration: 45_000_000,
};

/** The feature is on when model calls are on (the Gemini key is set; server only). */
export function isVideoReadConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return isModelConfigured(env);
}

export type VideoReadSkip = "off" | "noVideo" | "tooLong" | "hasContent" | "readBefore";

export type VideoReadDecision = { read: true } | { read: false; reason: VideoReadSkip };

export function videoReadDecision(input: {
  configured: boolean;
  video: {
    videoUrl?: string | null;
    videoDurationSeconds?: number | null;
    videoBytes?: number | null;
  } | null;
  content: { ingredients?: readonly unknown[] | null; steps?: readonly unknown[] | null };
  /** The Source's (or draft's) `videoReadAt`. */
  readAt: string | null | undefined;
}): VideoReadDecision {
  const { configured, video, content, readAt } = input;

  if (!configured) {
    return { read: false, reason: "off" };
  }

  if (!video?.videoUrl) {
    return { read: false, reason: "noVideo" };
  }

  if (readAt) {
    return { read: false, reason: "readBefore" };
  }

  const duration = video.videoDurationSeconds ?? null;
  const tooLong =
    duration != null
      ? duration > VIDEO_READ_LIMITS.maxDurationSeconds
      : (video.videoBytes ?? Infinity) > VIDEO_READ_LIMITS.maxBytesWithoutDuration;

  if (tooLong) {
    return { read: false, reason: "tooLong" };
  }

  if ((content.ingredients ?? []).length > 0 && (content.steps ?? []).length > 0) {
    return { read: false, reason: "hasContent" };
  }

  return { read: true };
}

/** One short sentence per skip, for "Read from video". */
export const VIDEO_READ_SKIP_MESSAGES: Record<VideoReadSkip, string> = {
  off: "Reading from the video is not set up for this Foodorio.",
  noVideo: "This Recipe has no stored video. Use \"Get video\" first.",
  tooLong: "The video is longer than 3 minutes, too long to read.",
  hasContent: "This Recipe already has ingredients and steps.",
  readBefore: "This video was read before. Edit the Recipe to add what is missing.",
};

/** The review note on a draft read from the video. */
export const VIDEO_READ_WARNING =
  "Read from the video. Check amounts and steps: an amount is filled only when the video says or shows it.";
