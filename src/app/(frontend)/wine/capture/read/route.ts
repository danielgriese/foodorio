import { NextResponse } from "next/server";

import { requireActiveHouseholdMembership } from "@/access/household-access";
import { memberMessage } from "@/i18n/server-messages";
import { imageForModel } from "@/media/media-storage";
import { formFiles, memberRequest, uploadError } from "@/media/photo-upload-request";
import { loadGrapeCatalog } from "@/wines/grape-catalog";
import { readWineLabel } from "@/wines/label-read";

/**
 * Wine Capture, step 1: multipart `front` and an optional `back` photo.
 * Responds with `{ reading }`, or `{ reading: null }` when the label could
 * not be read; the member then fills the fields. Stores nothing.
 */
export async function POST(request: Request) {
  const member = await memberRequest(request);

  if ("response" in member) {
    return member.response;
  }

  try {
    await requireActiveHouseholdMembership(member.req);
    const form = await request.formData();
    const [front] = formFiles(form, "front");
    const [back] = formFiles(form, "back");

    if (!front) {
      return NextResponse.json({ error: memberMessage("photos.addPhoto") }, { status: 400 });
    }

    const [photos, catalog] = await Promise.all([
      Promise.all(
        [front, ...(back ? [back] : [])].map(async (file) =>
          imageForModel(Buffer.from(await file.arrayBuffer())),
        ),
      ),
      loadGrapeCatalog(member.req.payload, member.req),
    ]);
    const result = await readWineLabel(photos, catalog);

    return NextResponse.json({ reading: result.status === "read" ? result.reading : null });
  } catch (error) {
    return uploadError(error, memberMessage("wine.labelNotRead"));
  }
}
