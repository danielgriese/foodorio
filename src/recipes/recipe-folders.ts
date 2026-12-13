import { ValidationError, type PayloadRequest } from "payload";

import type { CaptureDraft, RecipeFolder } from "../payload-types";
import { requireActiveHouseholdMembership } from "../access/household-access";
import { folderIds } from "./recipe-folder-rules";
import { getRecipe, type RecipeDetail } from "./recipe-library";
import { memberMessage } from "../i18n/server-messages";

/**
 * Recipe folders: named groupings that a Household makes and fills by hand
 * (CONTEXT.md, ADR-0008). Every Household member sees every folder and may
 * create, rename, delete and fill it. Nothing here fills a folder from
 * tags, presets or a model call.
 *
 * The Household is the boundary: every read and write runs with the
 * member's access, and the collections accept only folders of the record's
 * own Household.
 */

export type RecipeFolderSummary = {
  id: number;
  name: string;
  /** Recipes in the folder. Discarded Recipes do not count. */
  recipeCount: number;
};

const MISSING_FOLDER = memberMessage("folders.missing");

async function requireFolder(
  req: PayloadRequest,
  folderId: number,
): Promise<RecipeFolder> {
  const folders = await req.payload.find({
    collection: "recipe-folders",
    where: { id: { equals: folderId } },
    limit: 1,
    depth: 0,
    overrideAccess: false,
    req,
  });

  if (!folders.docs[0]) {
    throw new Error(MISSING_FOLDER);
  }

  return folders.docs[0];
}

/**
 * Two members can create the same name at the same moment; the unique
 * index then refuses the second write. Give that the duplicate message.
 */
async function withDuplicateMessage<Result>(
  write: () => Promise<Result>,
): Promise<Result> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof ValidationError) {
      throw new Error(memberMessage("folders.nameTaken"));
    }

    throw error;
  }
}

/** The Household's Recipe folders, A–Z, each with its Recipe count. */
export async function listRecipeFolders(
  req: PayloadRequest,
): Promise<RecipeFolderSummary[]> {
  await requireActiveHouseholdMembership(req);

  const [folders, recipes] = await Promise.all([
    req.payload.find({
      collection: "recipe-folders",
      pagination: false,
      depth: 0,
      overrideAccess: false,
      req,
    }),
    req.payload.find({
      collection: "recipes",
      where: { judgment: { not_equals: "discarded" } },
      select: { folders: true },
      pagination: false,
      depth: 0,
      overrideAccess: false,
      req,
    }),
  ]);
  const counts = new Map<number, number>();

  for (const recipe of recipes.docs) {
    for (const id of folderIds(recipe.folders)) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  return folders.docs
    .map(({ id, name }) => ({ id, name, recipeCount: counts.get(id) ?? 0 }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

export async function createRecipeFolder(
  req: PayloadRequest,
  name: string,
): Promise<RecipeFolder> {
  const active = await requireActiveHouseholdMembership(req);

  return withDuplicateMessage(() =>
    req.payload.create({
      collection: "recipe-folders",
      data: {
        household: Number(active.householdId),
        name,
        nameKey: "", // assigned by the collection hook
      },
      depth: 0,
      overrideAccess: false,
      req,
    }),
  );
}

export async function renameRecipeFolder(
  req: PayloadRequest,
  folderId: number,
  name: string,
): Promise<RecipeFolder> {
  await requireActiveHouseholdMembership(req);
  const folder = await requireFolder(req, folderId);

  return withDuplicateMessage(() =>
    req.payload.update({
      collection: "recipe-folders",
      id: folder.id,
      data: { name },
      depth: 0,
      overrideAccess: false,
      req,
    }),
  );
}

/**
 * Deletes the folder. The database removes it from every Recipe and
 * Capture draft (foreign key cascade); the Recipes stay.
 */
export async function deleteRecipeFolder(
  req: PayloadRequest,
  folderId: number,
): Promise<boolean> {
  await requireActiveHouseholdMembership(req);
  const folder = await requireFolder(req, folderId);

  await req.payload.delete({
    collection: "recipe-folders",
    id: folder.id,
    overrideAccess: false,
    req,
  });

  return true;
}

/** Puts the Recipe in exactly these folders. Lifecycle state is untouched. */
export async function setRecipeFolders(
  req: PayloadRequest,
  recipeId: number,
  folders: number[],
): Promise<RecipeDetail> {
  await requireActiveHouseholdMembership(req);
  await req.payload.update({
    collection: "recipes",
    id: recipeId,
    data: { folders: folderIds(folders) },
    depth: 0,
    overrideAccess: false,
    req,
  });

  return getRecipe(req, recipeId);
}

/** The folders a member chose in the Capture review; see `confirmCapture`. */
export async function setCaptureDraftFolders(
  req: PayloadRequest,
  draftId: number,
  folders: number[],
): Promise<CaptureDraft> {
  await requireActiveHouseholdMembership(req);

  return req.payload.update({
    collection: "capture-drafts",
    id: draftId,
    data: { folders: folderIds(folders) },
    depth: 0,
    overrideAccess: false,
    req,
  });
}
