import { NextResponse } from "next/server";

import { setCaptureDishPhoto } from "@/capture/capture-inputs";
import {
  formFiles,
  memberRequest,
  routeId,
  toMemberPhoto,
  uploadError,
} from "@/media/photo-upload-request";
import { memberMessage } from "@/i18n/server-messages";

/**
 * Capture review of a photo Capture: a multipart `photo` field (a dish photo
 * taken now, or a crop of a page photo) becomes the suggested Recipe image.
 * Responds with `{ mediaId }`.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const draftId = routeId((await params).id);
  const member = await memberRequest(request);

  if ("response" in member) {
    return member.response;
  }

  if (!draftId) {
    return NextResponse.json({ error: memberMessage("photos.unknownDraft") }, { status: 404 });
  }

  try {
    const [file] = formFiles(await request.formData(), "photo");

    if (!file) {
      return NextResponse.json({ error: memberMessage("photos.addPhoto") }, { status: 400 });
    }

    const mediaId = await setCaptureDishPhoto(member.req, draftId, await toMemberPhoto(file));
    return NextResponse.json({ mediaId });
  } catch (error) {
    return uploadError(error, memberMessage("photos.photoNotSaved"));
  }
}
