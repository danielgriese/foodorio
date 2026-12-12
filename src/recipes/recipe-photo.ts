import type { PayloadRequest } from "payload";

import { requireActiveHouseholdMembership } from "../access/household-access";
import { storeMemberPhoto, type MemberPhotoUpload } from "../media/media-storage";
import type { Recipe } from "../payload-types";

/**
 * A member's own Recipe image: a photo taken or chosen on Recipe edit (for
 * example after cooking), replacing any image read from the Source. Every
 * operation acts for the requesting Household member with access control
 * on, so only Recipes of their own Household change.
 */
async function findOwnRecipe(req: PayloadRequest, recipeId: number): Promise<Recipe> {
  await requireActiveHouseholdMembership(req);
  return req.payload.findByID({
    collection: "recipes",
    id: recipeId,
    depth: 0,
    overrideAccess: false,
    req,
  });
}

/** Stores the photo as Media and makes it the Recipe image. Returns the Media id. */
export async function setRecipePhoto(
  req: PayloadRequest,
  recipeId: number,
  photo: MemberPhotoUpload,
): Promise<number> {
  const recipe = await findOwnRecipe(req, recipeId);
  const mediaId = await storeMemberPhoto(req, photo, recipe.title);

  await req.payload.update({
    collection: "recipes",
    id: recipe.id,
    // No image URL: the image is the member's photo, not a Source image.
    data: { image: mediaId, imageUrl: null },
    depth: 0,
    overrideAccess: false,
    req,
  });

  return mediaId;
}

/** Removes the Recipe image (a member photo or a Source image). */
export async function removeRecipeImage(req: PayloadRequest, recipeId: number): Promise<void> {
  const recipe = await findOwnRecipe(req, recipeId);

  await req.payload.update({
    collection: "recipes",
    id: recipe.id,
    data: { image: null, imageUrl: null },
    depth: 0,
    overrideAccess: false,
    req,
  });
}
