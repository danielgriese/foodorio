import type { Field } from "payload";

import { operatorOnlyField } from "../../access/household-access";

/**
 * The Stored video of a Source (an Instagram post's MP4, kept for the
 * Household's own player). Written only by trusted operations in
 * src/sources/source-video.ts; members read them. A Capture draft carries
 * the same fields until confirm moves them to its Source.
 */
export const videoFields: Field[] = [
  {
    // Public storage URL the player loads (never Instagram's signed URL).
    name: "videoUrl",
    type: "text",
    access: { create: operatorOnlyField, update: operatorOnlyField },
  },
  {
    // Object name in the video storage; needed to delete the file.
    name: "videoStorageKey",
    type: "text",
    index: true,
    access: { create: operatorOnlyField, update: operatorOnlyField },
  },
  {
    name: "videoBytes",
    type: "number",
    access: { create: operatorOnlyField, update: operatorOnlyField },
  },
  {
    name: "videoDurationSeconds",
    type: "number",
    access: { create: operatorOnlyField, update: operatorOnlyField },
  },
  {
    name: "videoFetchedAt",
    type: "date",
    access: { create: operatorOnlyField, update: operatorOnlyField },
  },
];

/**
 * Whether Instagram's public embed plays the post in place (see
 * `InstagramPlayback` in src/sources/instagram-embed.ts); empty while
 * unknown. Read from the embed page at Capture, at "Get video", or by the
 * playback check of an older Source. Kept when a Stored video is released.
 */
export const instagramPlaybackField: Field = {
  name: "instagramPlayback",
  type: "select",
  options: [
    { label: "Plays in the embed", value: "playable" },
    { label: "Video only on Instagram", value: "linkOnly" },
    { label: "Not a video", value: "notVideo" },
  ],
  access: { create: operatorOnlyField, update: operatorOnlyField },
};

/**
 * When the Recipe was read from this Stored video with the video model
 * (src/extraction/video-reader.ts); empty while it was never read. Set
 * before the model call and kept on "found" and "nothing found", so one
 * Source is read at most once; a failed call clears it again. A Capture
 * draft carries it until confirm moves it to its Source. Kept when the
 * Stored video is released.
 */
export const videoReadAtField: Field = {
  name: "videoReadAt",
  type: "date",
  access: { create: operatorOnlyField, update: operatorOnlyField },
};

export type StoredVideoFields = {
  videoUrl: string | null;
  videoStorageKey: string | null;
  videoBytes: number | null;
  videoDurationSeconds: number | null;
  videoFetchedAt: string | null;
};

export const NO_VIDEO: StoredVideoFields = {
  videoUrl: null,
  videoStorageKey: null,
  videoBytes: null,
  videoDurationSeconds: null,
  videoFetchedAt: null,
};

export function videoFieldsOf(doc: Partial<StoredVideoFields>): StoredVideoFields {
  return {
    videoUrl: doc.videoUrl ?? null,
    videoStorageKey: doc.videoStorageKey ?? null,
    videoBytes: doc.videoBytes ?? null,
    videoDurationSeconds: doc.videoDurationSeconds ?? null,
    videoFetchedAt: doc.videoFetchedAt ?? null,
  };
}
