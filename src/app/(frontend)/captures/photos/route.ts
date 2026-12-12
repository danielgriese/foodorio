import config from "@payload-config";
import { NextResponse } from "next/server";
import { createLocalReq, getPayload } from "payload";

import { MAX_CAPTURE_PHOTOS, submitPhotoCapture } from "@/capture/capture-inputs";

/**
 * Photo Capture upload (multipart `photos` fields, in page order). File
 * uploads stay outside GraphQL; everything after the upload is the normal
 * Capture draft flow. Responds with `{ draftId }`.
 */
export async function POST(request: Request) {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: request.headers });

  if (!user) {
    return NextResponse.json({ error: "Open Foodorio with your access link first." }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Send the photos as a form upload." }, { status: 400 });
  }

  const files = form
    .getAll("photos")
    .filter((value): value is File => value instanceof File && value.size > 0)
    .slice(0, MAX_CAPTURE_PHOTOS + 1);

  try {
    const req = await createLocalReq({ user }, payload);
    const photos = await Promise.all(
      files.map(async (file) => ({
        data: Buffer.from(await file.arrayBuffer()),
        mimeType: file.type,
        name: file.name || "photo.jpg",
      })),
    );
    const { draftId } = await submitPhotoCapture(req, photos);
    return NextResponse.json({ draftId });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The photos could not be saved." },
      { status: 400 },
    );
  }
}
