import { readFile } from "node:fs/promises";
import path from "node:path";
import { cloudStoragePlugin } from "@payloadcms/plugin-cloud-storage";
import type { CollectionConfig, PayloadRequest, Plugin } from "payload";
import sharp from "sharp";

import { fetchPublic } from "../sources/public-fetch";
import { gcsMediaAdapter, gcsMediaBucket, readGcsMedia } from "./gcs-media-adapter";
import { blobFileUrl, blobStoreFromEnv, vercelBlobAdapter, type BlobStore } from "./vercel-blob-adapter";
import { gcsConfigFromEnv, type GcsConfig } from "./video-storage";
import { memberMessage } from "../i18n/server-messages";

/**
 * Media storage seam. Images live in the Payload `media` upload collection.
 * The store is chosen by environment, first match wins:
 *   1. Google Cloud Storage: the `GCS_*` values of the video bucket (see
 *      video-storage.ts). Media files go under `media/` in that bucket. A
 *      file the bucket does not hold yet is read from Vercel Blob when Blob
 *      is configured too, so images keep working before and during
 *      `npm run media:migrate-to-gcs`.
 *   2. Vercel Blob: `BLOB_STORE_ID` + Vercel OIDC, or a classic
 *      `BLOB_READ_WRITE_TOKEN`.
 *   3. Local disk under `media/`.
 * Callers only use the functions below and the Media document's
 * `url`/`sizes`, which are `/api/media/file/<name>` in every mode.
 */
export type MediaStorageChoice =
  | { name: "gcs"; gcs: GcsConfig; blob: BlobStore | null }
  | { name: "vercel-blob"; blob: BlobStore }
  | { name: "local" };

export function mediaStorageFromEnv(env: NodeJS.ProcessEnv = process.env): MediaStorageChoice {
  const gcs = gcsConfigFromEnv(env);
  const blob = blobStoreFromEnv(env);

  if (gcs) {
    return { name: "gcs", gcs, blob };
  }

  return blob ? { name: "vercel-blob", blob } : { name: "local" };
}

const storage = mediaStorageFromEnv();

function blobStaticHandler(blob: BlobStore) {
  // The Blob adapter ignores its arguments; only its file route is needed.
  return vercelBlobAdapter(blob)({} as Parameters<ReturnType<typeof vercelBlobAdapter>>[0]).staticHandler;
}

/** Payload plugin that puts `media` files in the chosen store; a no-op on local disk. */
export function mediaStoragePlugin(choice: MediaStorageChoice = storage): Plugin {
  const adapter =
    choice.name === "gcs"
      ? gcsMediaAdapter(choice.gcs, {
          fallback: choice.blob ? blobStaticHandler(choice.blob) : undefined,
        })
      : choice.name === "vercel-blob"
        ? vercelBlobAdapter(choice.blob)
        : null;

  return cloudStoragePlugin({
    enabled: Boolean(adapter),
    collections: { media: { adapter } },
  });
}

export const mediaUploadConfig: CollectionConfig["upload"] = {
  // Local disk under the project root (gitignored). Ignored when a cloud
  // store is active, because mediaStoragePlugin sets disableLocalStorage.
  staticDir: path.resolve(process.cwd(), "media"),
  mimeTypes: ["image/*"],
  imageSizes: [
    { name: "card", width: 640, withoutEnlargement: true },
    { name: "hero", width: 1280, withoutEnlargement: true },
  ],
  adminThumbnail: "card",
};

const MAX_IMAGE_BYTES = 12_000_000;
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

/**
 * Stores image bytes as a Media document (trusted path; callers decide who
 * may trigger it). Used for cached Source images and, later, member photos.
 */
export async function storeImage(
  req: PayloadRequest,
  image: { data: Buffer; mimeType: string; name: string },
  meta: { alt?: string | null; sourceUrl?: string | null },
): Promise<number> {
  const media = await req.payload.create({
    collection: "media",
    data: { alt: meta.alt ?? undefined, sourceUrl: meta.sourceUrl ?? undefined },
    file: {
      data: image.data,
      mimetype: image.mimeType,
      name: image.name,
      size: image.data.length,
    },
    overrideAccess: true,
    req,
  });

  return media.id;
}

/**
 * Downloads a remote Source image into Media once and returns its id.
 * Returns null (never throws) when the image cannot be fetched or is not an
 * image, so a missing image never fails a Capture.
 */
export async function cacheRemoteImage(
  req: PayloadRequest,
  imageUrl: string | null,
  alt: string | null,
): Promise<number | null> {
  if (!imageUrl) {
    return null;
  }

  try {
    const existing = await req.payload.find({
      collection: "media",
      where: { sourceUrl: { equals: imageUrl } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    });

    if (existing.docs[0]) {
      return existing.docs[0].id;
    }

    const response = await fetchPublic(imageUrl, {
      accept: "image/avif,image/webp,image/jpeg,image/png,image/*",
      maxBytes: MAX_IMAGE_BYTES,
    });
    const mimeType = response.contentType?.split(";")[0].trim().toLowerCase();

    if (!mimeType || !EXTENSIONS[mimeType]) {
      return null;
    }

    return await storeImage(
      req,
      {
        data: response.body,
        mimeType,
        name: `source-image-${Date.now()}.${EXTENSIONS[mimeType]}`,
      },
      { alt, sourceUrl: imageUrl },
    );
  } catch (error) {
    req.payload.logger.warn({
      err: error,
      msg: `Could not cache Source image ${imageUrl}.`,
    });
    return null;
  }
}

const MAX_SUPPLIED_IMAGE_BYTES = 6_000_000;

/**
 * Stores a Source image whose bytes the member's browser supplied (the
 * bookmarklet reads it where the image host refuses Foodorio's server).
 * Takes a `data:image/...;base64,` URL, re-encodes it, and records the
 * remote URL so a later cache lookup by that URL reuses it. Returns null
 * for anything that is not a readable image.
 */
export async function storeSuppliedImage(
  req: PayloadRequest,
  dataUrl: string,
  imageUrl: string | null,
  alt: string | null,
): Promise<number | null> {
  const match = dataUrl.match(/^data:image\/[\w.+-]+;base64,([A-Za-z0-9+/=]+)$/);

  if (!match) {
    return null;
  }

  const bytes = Buffer.from(match[1], "base64");

  if (bytes.length === 0 || bytes.length > MAX_SUPPLIED_IMAGE_BYTES) {
    return null;
  }

  try {
    const data = await sharp(bytes)
      .rotate()
      .resize({ width: MAX_STORED_PHOTO_EDGE, height: MAX_STORED_PHOTO_EDGE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
    return await storeImage(
      req,
      { data, mimeType: "image/jpeg", name: `source-image-${Date.now()}.jpg` },
      { alt, sourceUrl: imageUrl },
    );
  } catch (error) {
    req.payload.logger.warn({ err: error, msg: "A browser-supplied Source image could not be read." });
    return null;
  }
}

/** A photo a Household member uploads (for example a cookbook page). */
export type MemberPhotoUpload = { data: Buffer; mimeType: string; name: string };

const MAX_PHOTO_UPLOAD_BYTES = 25_000_000;
const MAX_STORED_PHOTO_EDGE = 2400;
const MAX_MODEL_PHOTO_EDGE = 2000;

/**
 * Stores a member photo as Media: honours the camera orientation, downscales
 * it to a readable size, and re-encodes it as JPEG (also converting HEIC
 * where the platform's sharp supports it). Returns the Media id.
 */
export async function storeMemberPhoto(
  req: PayloadRequest,
  photo: MemberPhotoUpload,
  alt: string,
): Promise<number> {
  if (photo.data.length > MAX_PHOTO_UPLOAD_BYTES) {
    throw new Error(memberMessage("photos.tooLarge"));
  }

  let data: Buffer;
  try {
    data = await sharp(photo.data)
      .rotate()
      .resize({
        width: MAX_STORED_PHOTO_EDGE,
        height: MAX_STORED_PHOTO_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    throw new Error(memberMessage("photos.notAnImage", { name: photo.name }));
  }

  const baseName = photo.name.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-") || "photo";
  return storeImage(
    req,
    { data, mimeType: "image/jpeg", name: `${baseName}-${Date.now()}.jpg` },
    { alt },
  );
}

/**
 * Reads stored Media as a JPEG sized for model input (trusted path, used by
 * the background extraction).
 */
export async function readImageForModel(
  req: PayloadRequest,
  mediaId: number,
): Promise<{ mediaType: "image/jpeg"; data: string }> {
  const media = await req.payload.findByID({
    collection: "media",
    id: mediaId,
    depth: 0,
    overrideAccess: true,
    req,
  });

  if (!media.filename) {
    throw new Error(`Media ${mediaId} has no file.`);
  }

  return imageForModel(await readMediaBytes(media.filename));
}

/** Image bytes as an upright JPEG sized for model input. */
export async function imageForModel(
  bytes: Buffer,
): Promise<{ mediaType: "image/jpeg"; data: string }> {
  const data = await sharp(bytes)
    .rotate()
    .resize({
      width: MAX_MODEL_PHOTO_EDGE,
      height: MAX_MODEL_PHOTO_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 85 })
    .toBuffer();

  return { mediaType: "image/jpeg", data: data.toString("base64") };
}

/** Reads a stored file from Vercel Blob; null when the store does not hold it. */
export async function readBlobMedia(blob: BlobStore, filename: string): Promise<Buffer | null> {
  const response = await fetch(blobFileUrl(blob, path.basename(filename)));

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Media file could not be read (${response.status}).`);
  }

  return Buffer.from(await response.arrayBuffer());
}

/** Reads the stored original from the chosen store (see the seam comment above). */
async function readMediaBytes(filename: string): Promise<Buffer> {
  if (storage.name === "local") {
    const staticDir = path.resolve(process.cwd(), "media");
    return readFile(path.join(staticDir, path.basename(filename)));
  }

  const bytes =
    (storage.name === "gcs"
      ? await readGcsMedia(await gcsMediaBucket(storage.gcs), filename)
      : null) ?? (storage.blob ? await readBlobMedia(storage.blob, filename) : null);

  if (!bytes) {
    throw new Error("Media file could not be read (404).");
  }

  return bytes;
}
