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
