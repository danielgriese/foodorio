import { readFile } from "node:fs/promises";
import path from "node:path";
import { cloudStoragePlugin } from "@payloadcms/plugin-cloud-storage";
import type { CollectionConfig, PayloadRequest, Plugin } from "payload";
import sharp from "sharp";

import { fetchPublic } from "../sources/public-fetch";
import { blobFileUrl, blobStoreFromEnv, vercelBlobAdapter } from "./vercel-blob-adapter";

/**
 * Media storage seam. Images live in the Payload `media` upload collection.
 * With Vercel Blob credentials (`BLOB_STORE_ID` + Vercel OIDC, or a classic
 * `BLOB_READ_WRITE_TOKEN`), `mediaStoragePlugin` stores `media` files in the
 * Blob store and turns off local storage; without them, files stay on local
 * disk under `media/`. Callers only use the functions below and the Media
 * document's `url`/`sizes`, which are `/api/media/file/<name>` in both modes.
 */
const blobStore = blobStoreFromEnv();

/** Payload plugin that puts `media` files in Vercel Blob; a no-op without Blob env. */
export function mediaStoragePlugin(): Plugin {
  return cloudStoragePlugin({
    enabled: Boolean(blobStore),
    collections: { media: { adapter: blobStore ? vercelBlobAdapter(blobStore) : null } },
  });
}

export const mediaUploadConfig: CollectionConfig["upload"] = {
  // Local disk under the project root (gitignored). Ignored when Vercel Blob
  // is active, because mediaStoragePlugin sets disableLocalStorage.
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
    throw new Error("A photo is too large (25 MB at most).");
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
    throw new Error(`"${photo.name}" is not an image Foodorio can read.`);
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

  const bytes = await readMediaBytes(media.filename);
  const data = await sharp(bytes)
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

/** Reads the stored original from Vercel Blob, or from local disk without Blob env. */
async function readMediaBytes(filename: string): Promise<Buffer> {
  if (blobStore) {
    const url = blobFileUrl(blobStore, path.basename(filename));
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Media file could not be read (${response.status}).`);
    }

    return Buffer.from(await response.arrayBuffer());
  }

  const staticDir = path.resolve(process.cwd(), "media");
  return readFile(path.join(staticDir, path.basename(filename)));
}
