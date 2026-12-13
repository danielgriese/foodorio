/**
 * Browser-side photo helpers: shrink phone photos before upload, crop an
 * image to a canvas, and send one photo to an upload route. Hosted functions
 * reject request bodies over about 4.5 MB, so every upload stays under
 * UPLOAD_BUDGET_BYTES; photos shrink further until they fit.
 */
export const UPLOAD_BUDGET_BYTES = 4_000_000;

/** A key of the `capture` namespace that holds the text of a photo error. */
export type PhotoErrorKey =
  | "photoError.tooLarge"
  | "photoError.cropFailed"
  | "photoError.cropLoadFailed"
  | "photoError.uploadFailed"
  | "photoError.saveFailed";

/**
 * A photo failure the member sees. This module has no interface language,
 * so the error carries the key; the component translates it
 * (`usePhotoErrorMessage` in src/components/photo-crop-sheet.tsx).
 */
export class PhotoError extends Error {
  constructor(readonly key: PhotoErrorKey) {
    super(key);
    this.name = "PhotoError";
  }
}

const UPLOAD_STEPS = [
  { edge: 2000, quality: 0.82 },
  { edge: 1600, quality: 0.75 },
  { edge: 1280, quality: 0.7 },
];

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** Shrinks a phone photo before upload (keeps requests small); falls back to the original. */
async function downscale(file: Blob, edge: number, quality: number): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return (await canvasToJpeg(canvas, quality)) ?? file;
  } catch {
    return file;
  }
}

/**
 * Shrinks all photos of one upload together until their total fits the
 * budget. Throws a `PhotoError` when they still do not fit.
 */
export async function shrinkForUpload(photos: Blob[]): Promise<Blob[]> {
  let blobs: Blob[] = [];
  for (const { edge, quality } of UPLOAD_STEPS) {
    blobs = await Promise.all(photos.map((photo) => downscale(photo, edge, quality)));
    if (blobs.reduce((sum, blob) => sum + blob.size, 0) <= UPLOAD_BUDGET_BYTES) {
      return blobs;
    }
  }
  throw new PhotoError("photoError.tooLarge");
}

/** A JPEG file name for an upload, based on the original name. */
export function jpegName(name: string | undefined, fallback = "photo"): string {
  const base = (name ?? "").replace(/\.\w+$/, "") || fallback;
  return `${base}.jpg`;
}

/** Pixel area of an image to keep (react-easy-crop's `croppedAreaPixels`). */
export type CropArea = { x: number; y: number; width: number; height: number };

/**
 * Cuts `area` out of the image at `src` (a blob URL or a same-origin Media
 * URL) and returns it as a JPEG, at most 2000 px on the long edge.
 */
export async function cropToJpeg(src: string, area: CropArea): Promise<Blob> {
  const image = new Image();
  image.decoding = "async";
  image.src = src;
  await image.decode();

  const scale = Math.min(1, 2000 / Math.max(area.width, area.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(area.width * scale));
  canvas.height = Math.max(1, Math.round(area.height * scale));
  canvas
    .getContext("2d")
    ?.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);

  const blob = await canvasToJpeg(canvas, 0.85);
  if (!blob) {
    throw new PhotoError("photoError.cropFailed");
  }
  return blob;
}

/**
 * Sends one photo as the multipart `photo` field to an upload route and
 * returns the new Media id.
 */
export async function uploadPhoto(url: string, photo: Blob, name: string): Promise<number> {
  const [small] = await shrinkForUpload([photo]);
  const body = new FormData();
  body.append("photo", small, jpegName(name));
  const response = await fetch(url, { method: "POST", body, credentials: "include" });
  const result = (await response.json().catch(() => ({}))) as {
    mediaId?: number;
    error?: string;
  };

  if (!response.ok || !result.mediaId) {
    // A text from the upload route is a server message; the component translates it.
    throw result.error ? new Error(result.error) : new PhotoError("photoError.uploadFailed");
  }

  return result.mediaId;
}
