import { NextResponse } from "next/server";

import {
  formFiles,
  memberRequest,
  routeId,
  toMemberPhoto,
  uploadError,
} from "@/media/photo-upload-request";
import { removeRecipeImage, setRecipePhoto } from "@/recipes/recipe-photo";
import { memberMessage } from "@/i18n/server-messages";

/**
 * Recipe edit: POST a multipart `photo` field to make it the Recipe image
 * (responds with `{ mediaId }`); DELETE removes the Recipe image.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const recipeId = routeId((await params).id);
  const member = await memberRequest(request);

  if ("response" in member) {
    return member.response;
  }

  if (!recipeId) {
    return NextResponse.json({ error: memberMessage("photos.unknownRecipe") }, { status: 404 });
  }

  try {
    const [file] = formFiles(await request.formData(), "photo");

    if (!file) {
      return NextResponse.json({ error: memberMessage("photos.addPhoto") }, { status: 400 });
    }

    const mediaId = await setRecipePhoto(member.req, recipeId, await toMemberPhoto(file));
    return NextResponse.json({ mediaId });
  } catch (error) {
    return uploadError(error, memberMessage("photos.photoNotSaved"));
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const recipeId = routeId((await params).id);
  const member = await memberRequest(request);

  if ("response" in member) {
    return member.response;
  }

  if (!recipeId) {
    return NextResponse.json({ error: memberMessage("photos.unknownRecipe") }, { status: 404 });
  }

  try {
    await removeRecipeImage(member.req, recipeId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return uploadError(error, memberMessage("photos.imageNotRemoved"));
  }
}
