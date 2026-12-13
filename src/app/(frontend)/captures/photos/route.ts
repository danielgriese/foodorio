import { NextResponse } from "next/server";

import { MAX_CAPTURE_PHOTOS, submitPhotoCapture } from "@/capture/capture-inputs";
import {
  formFiles,
  memberRequest,
  toMemberPhoto,
  uploadError,
} from "@/media/photo-upload-request";
import { memberMessage } from "@/i18n/server-messages";

/**
 * Photo Capture upload: multipart `photos` fields (the recipe pages, in page
 * order) and an optional `dishPhoto` field (the Recipe image, not read as a
 * page). Everything after the upload is the normal Capture draft flow.
 * Responds with `{ draftId }`.
 */
export async function POST(request: Request) {
  const member = await memberRequest(request);

  if ("response" in member) {
    return member.response;
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: memberMessage("photos.formUpload") }, { status: 400 });
  }

  const pages = formFiles(form, "photos").slice(0, MAX_CAPTURE_PHOTOS + 1);
  const [dish] = formFiles(form, "dishPhoto");

  try {
    const photos = await Promise.all(pages.map(toMemberPhoto));
    const dishPhoto = dish ? await toMemberPhoto(dish) : null;
    const { draftId } = await submitPhotoCapture(member.req, photos, dishPhoto);
    return NextResponse.json({ draftId });
  } catch (error) {
    return uploadError(error, memberMessage("photos.photosNotSaved"));
  }
}
