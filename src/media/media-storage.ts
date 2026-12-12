import { readFile } from "node:fs/promises";
import path from "node:path";
import type { CollectionConfig, PayloadRequest } from "payload";
import sharp from "sharp";

import { fetchPublic } from "../sources/public-fetch";

/**
 * Media storage seam. Images live in the Payload `media` upload collection,
 * stored on local disk today. To move to Vercel Blob (or S3), register the
 * Payload storage adapter plugin for the `media` collection in
 * payload.config.ts and drop `staticDir`; callers only use the functions
 * below and the Media document's `url`/`sizes`.
 */
export const mediaUploadConfig: CollectionConfig["upload"] = {
  // Local disk under the project root (gitignored); not durable on Vercel.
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

  const staticDir = path.resolve(process.cwd(), "media");
  const bytes = await readFile(path.join(staticDir, path.basename(media.filename)));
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
