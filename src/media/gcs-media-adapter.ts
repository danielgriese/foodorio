import type { Adapter, StaticHandler } from "@payloadcms/plugin-cloud-storage/types";
import { getRangeRequestInfo } from "payload/internal";

import { gcsPublicUrl, type GcsConfig } from "./video-storage";

/**
 * Payload cloud-storage adapter for Media in the Google Cloud Storage
 * bucket that also holds Stored videos. Files keep their Payload filename
 * under `media/` in the bucket, and Payload serves them at
 * `/api/media/file/<name>` through `staticHandler`, so Media documents and
 * their URLs do not change with the storage.
 *
 * A small own adapter instead of `@payloadcms/storage-gcs`: that plugin
 * cannot fall back to another store for a file the bucket does not hold
 * yet, and it brings a second major version of `@google-cloud/storage`.
 */
export const GCS_MEDIA_PREFIX = "media";

const CACHE_CONTROL = "public, max-age=31536000";

/** Object name in the bucket of a Media file (original or generated size). */
export function gcsMediaKey(filename: string): string {
  // Payload filenames have no directory part; drop one if it ever appears.
  return `${GCS_MEDIA_PREFIX}/${filename.split(/[\\/]/).pop() ?? ""}`;
}

/** The part of `@google-cloud/storage` the Media code uses (a seam for tests). */
export type GcsMediaBucket = {
  file(name: string): {
    save(
      data: Buffer,
      options: { resumable: boolean; contentType: string; metadata: { cacheControl: string } },
    ): Promise<unknown>;
    delete(options: { ignoreNotFound: boolean }): Promise<unknown>;
    exists(): Promise<[boolean]>;
    download(): Promise<[Buffer]>;
    getMetadata(): Promise<[{ size?: string | number; contentType?: string; etag?: string }]>;
    createReadStream(options: { start?: number; end?: number }): NodeJS.ReadableStream;
  };
};

const buckets = new Map<string, Promise<GcsMediaBucket>>();

/** The real bucket; the client is created once for each bucket. */
export function gcsMediaBucket(config: GcsConfig): Promise<GcsMediaBucket> {
  let bucket = buckets.get(config.bucket);

  if (!bucket) {
    // Loaded on first use: the library is large and only needed with GCS.
    bucket = import("@google-cloud/storage").then(({ Storage }) => {
      const storage = new Storage({
        projectId: config.projectId,
        credentials: { client_email: config.clientEmail, private_key: config.privateKey },
      });
      return storage.bucket(config.bucket) as unknown as GcsMediaBucket;
    });
    buckets.set(config.bucket, bucket);
  }

  return bucket;
}

export function isGcsNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === 404;
}

export async function saveGcsMedia(
  bucket: GcsMediaBucket,
  filename: string,
  data: Buffer,
  contentType: string,
): Promise<void> {
  await bucket.file(gcsMediaKey(filename)).save(data, {
    // One request: Media files are small and already in memory.
    resumable: false,
    contentType,
    metadata: { cacheControl: CACHE_CONTROL },
  });
}

/** The stored bytes, or null when the bucket does not hold the file. */
export async function readGcsMedia(bucket: GcsMediaBucket, filename: string): Promise<Buffer | null> {
  try {
    const [data] = await bucket.file(gcsMediaKey(filename)).download();
    return data;
  } catch (error) {
    if (isGcsNotFound(error)) {
      return null;
    }
    throw error;
  }
}

export type GcsMediaAdapterOptions = {
  bucketFor?: (config: GcsConfig) => Promise<GcsMediaBucket>;
  /**
   * Serves a file the bucket does not hold: the earlier store (Vercel Blob)
   * until `npm run media:migrate-to-gcs` copied every file.
   */
  fallback?: StaticHandler;
};

export function gcsMediaAdapter(
  config: GcsConfig,
  { bucketFor = gcsMediaBucket, fallback }: GcsMediaAdapterOptions = {},
): Adapter {
  return () => ({
    name: "gcs",
    generateURL: ({ filename }) => gcsPublicUrl(config.bucket, gcsMediaKey(filename)),
    handleUpload: async ({ data, file }) => {
      await saveGcsMedia(await bucketFor(config), file.filename, file.buffer, file.mimeType);
      return data;
    },
    handleDelete: async ({ filename }) => {
      const bucket = await bucketFor(config);
      await bucket.file(gcsMediaKey(filename)).delete({ ignoreNotFound: true });
    },
    staticHandler: async (req, args) => {
      try {
        const bucket = await bucketFor(config);
        const file = bucket.file(gcsMediaKey(args.params.filename));
        const [metadata] = await file.getMetadata();
        const range = getRangeRequestInfo({
          fileSize: Number(metadata.size),
          rangeHeader: req.headers.get("range"),
        });

        if (range.type === "invalid") {
          return new Response(null, { headers: new Headers(range.headers), status: range.status });
        }

        const contentType = String(metadata.contentType ?? "application/octet-stream");
        const etag = String(metadata.etag ?? "");
        const headers = new Headers({
          ...range.headers,
          "Cache-Control": CACHE_CONTROL,
          "Content-Type": contentType,
          ETag: etag,
        });

        if (contentType === "image/svg+xml") {
          headers.set("Content-Security-Policy", "script-src 'none'");
        }

        if (etag && req.headers.get("if-none-match") === etag) {
          return new Response(null, { headers, status: 304 });
        }

        const nodeStream = file.createReadStream(
          range.type === "partial" ? { start: range.rangeStart, end: range.rangeEnd } : {},
        );
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            nodeStream.on("data", (chunk: Buffer) => controller.enqueue(new Uint8Array(chunk)));
            nodeStream.on("end", () => controller.close());
            nodeStream.on("error", (error) => controller.error(error));
          },
        });

        return new Response(body, { headers, status: range.status });
      } catch (error) {
        if (isGcsNotFound(error)) {
          return fallback ? fallback(req, args) : new Response(null, { status: 404 });
        }
        req.payload.logger.error({
          err: error,
          msg: "Could not read a Media file from Google Cloud Storage.",
        });
        return new Response("Internal Server Error", { status: 500 });
      }
    },
  });
}
