import { randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { Readable, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { del, put } from "@vercel/blob";

import { blobStoreFromEnv, type BlobStore } from "./vercel-blob-adapter";

/**
 * Video storage seam. Stored Source videos (an Instagram post's MP4) live
 * outside Payload's `media` collection, as plain objects with an
 * unguessable name, served straight from the store so the browser gets
 * HTTP Range requests (iOS needs them for `<video>`).
 *
 * The adapter is chosen by environment, first match wins:
 *   1. Google Cloud Storage: `GCS_BUCKET`, `GCS_CLIENT_EMAIL`,
 *      `GCS_PRIVATE_KEY` (and `GCS_PROJECT_ID`). A public bucket with
 *      uniform bucket-level access; no per-object ACLs.
 *   2. Vercel Blob: the same store and credentials as Media.
 *   3. Local disk under `media/videos/`, served by `/videos/<name>` with
 *      Range support. Only outside Vercel (a function's disk is not
 *      durable).
 * Without any of them there is no video storage and the Capture stores no
 * video.
 */
export type StoredVideo = {
  /** Public URL the player loads. */
  url: string;
  /** What `deleteVideo` needs to remove the object. */
  key: string;
};

export type VideoStorage = {
  name: "gcs" | "vercel-blob" | "local";
  putVideo(
    key: string,
    body: ReadableStream<Uint8Array>,
    meta: { contentType: string; size: number | null },
  ): Promise<StoredVideo>;
  deleteVideo(key: string): Promise<void>;
};

const CACHE_CONTROL = "public, max-age=31536000, immutable";
const KEY = /^videos\/[a-f0-9]{32}\.mp4$/;

/** A new object name: 128 random bits, so the public URL cannot be guessed. */
export function newVideoKey(): string {
  return `videos/${randomBytes(16).toString("hex")}.mp4`;
}

// ---------------------------------------------------------------------------
// Google Cloud Storage

export type GcsConfig = {
  bucket: string;
  projectId: string | undefined;
  clientEmail: string;
  privateKey: string;
};

export function gcsConfigFromEnv(env: NodeJS.ProcessEnv = process.env): GcsConfig | null {
  const bucket = env.GCS_BUCKET?.trim();
  const clientEmail = env.GCS_CLIENT_EMAIL?.trim();
  // Vercel and .env files keep the PEM on one line with literal "\n".
  const privateKey = env.GCS_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();

  if (!bucket || !clientEmail || !privateKey) {
    return null;
  }

  return { bucket, projectId: env.GCS_PROJECT_ID?.trim() || undefined, clientEmail, privateKey };
}

export function gcsPublicUrl(bucket: string, key: string): string {
  return `https://storage.googleapis.com/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

/** The part of `@google-cloud/storage` this adapter uses (a seam for tests). */
export type GcsBucketLike = {
  file(name: string): {
    createWriteStream(options: {
      resumable: boolean;
      contentType: string;
      metadata: { cacheControl: string; contentType: string };
    }): NodeJS.WritableStream;
    delete(options: { ignoreNotFound: boolean }): Promise<unknown>;
  };
};

async function gcsBucket(config: GcsConfig): Promise<GcsBucketLike> {
  // Loaded on first use: the library is large and only needed with GCS.
  const { Storage } = await import("@google-cloud/storage");
  const storage = new Storage({
    projectId: config.projectId,
    credentials: { client_email: config.clientEmail, private_key: config.privateKey },
  });
  return storage.bucket(config.bucket) as unknown as GcsBucketLike;
}

export function gcsVideoStorage(
  config: GcsConfig,
  bucketFor: (config: GcsConfig) => Promise<GcsBucketLike> = gcsBucket,
): VideoStorage {
  return {
    name: "gcs",
    async putVideo(key, body, { contentType }) {
      const bucket = await bucketFor(config);
      // A resumable upload streams the body in chunks; the file never sits
      // in memory as a whole. Public read comes from the bucket's IAM
      // (allUsers: Storage Legacy Object Reader, get without list), not
      // from an object ACL.
      const upload = bucket.file(key).createWriteStream({
        resumable: true,
        contentType,
        metadata: { cacheControl: CACHE_CONTROL, contentType },
      });
      await pipeline(Readable.fromWeb(body as never), upload as Writable);
      return { url: gcsPublicUrl(config.bucket, key), key };
    },
    async deleteVideo(key) {
      const bucket = await bucketFor(config);
      await bucket.file(key).delete({ ignoreNotFound: true });
    },
  };
}

// ---------------------------------------------------------------------------
// Vercel Blob

/** The part of `@vercel/blob` this adapter uses (a seam for tests). */
export type BlobApi = {
  put: typeof put;
  del: typeof del;
};

export function blobVideoStorage(store: BlobStore, api: BlobApi = { put, del }): VideoStorage {
  return {
    name: "vercel-blob",
    async putVideo(key, body, { contentType }) {
      const blob = await api.put(key, body, {
        ...store.auth,
        access: "public",
        // Blob adds its own random suffix on top of the random key.
        addRandomSuffix: true,
        cacheControlMaxAge: 31536000,
        contentType,
      });
      return { url: blob.url, key: blob.pathname };
    },
    async deleteVideo(key) {
      await api.del(key, store.auth);
    },
  };
}

// ---------------------------------------------------------------------------
// Local disk (development)

export const LOCAL_VIDEO_ROUTE = "/videos";

export function localVideoDir(cwd = process.cwd()): string {
  return path.resolve(cwd, "media", "videos");
}

/** `videos/<hex>.mp4` → its file on disk; null for any other name. */
export function localVideoPath(key: string, dir = localVideoDir()): string | null {
  return KEY.test(key) ? path.join(dir, path.basename(key)) : null;
}

export function localVideoStorage(dir = localVideoDir()): VideoStorage {
  return {
    name: "local",
    async putVideo(key, body) {
      const file = localVideoPath(key, dir);
      if (!file) {
        throw new Error("Invalid video key.");
      }
      await mkdir(dir, { recursive: true });
      try {
        await pipeline(Readable.fromWeb(body as never), createWriteStream(file));
      } catch (error) {
        await rm(file, { force: true });
        throw error;
      }
      return { url: `${LOCAL_VIDEO_ROUTE}/${path.basename(key)}`, key };
    },
    async deleteVideo(key) {
      const file = localVideoPath(key, dir);
      if (file) {
        await rm(file, { force: true });
      }
    },
  };
}

// ---------------------------------------------------------------------------

/** The video storage for this environment, or null when there is none. */
export function videoStorageFromEnv(env: NodeJS.ProcessEnv = process.env): VideoStorage | null {
  const gcs = gcsConfigFromEnv(env);
  if (gcs) {
    return gcsVideoStorage(gcs);
  }

  const blob = blobStoreFromEnv(env);
  if (blob) {
    return blobVideoStorage(blob);
  }

  return env.VERCEL ? null : localVideoStorage();
}
