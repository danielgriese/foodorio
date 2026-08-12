import {
  commitTransaction,
  initTransaction,
  killTransaction,
  type PayloadRequest,
} from "payload";

import type { Recipe } from "../payload-types";
import {
  requireActiveHouseholdMembership,
} from "../access/household-access";
import {
  linkOnlyRecipeTitle,
  normalizeSourceUrl,
} from "../sources/source-url";

export type RecipeLibraryView = "all" | "try";

export async function listRecipeLibrary(
  req: PayloadRequest,
  view: RecipeLibraryView,
): Promise<Recipe[]> {
  await requireActiveHouseholdMembership(req);

  const recipes = await req.payload.find({
    collection: "recipes",
    where: view === "try" ? { inTryQueue: { equals: true } } : undefined,
    sort: "-createdAt",
    pagination: false,
    depth: 0,
    overrideAccess: false,
    req,
  });

  return recipes.docs;
}

export async function getRecipe(
  req: PayloadRequest,
  recipeId: number,
): Promise<Recipe> {
  await requireActiveHouseholdMembership(req);

  const recipe = await req.payload.findByID({
    collection: "recipes",
    id: recipeId,
    depth: 0,
    overrideAccess: false,
    req,
  });

  return recipe;
}

async function findRecipeBySource(
  req: PayloadRequest,
  sourceId: number | string,
): Promise<Recipe | undefined> {
  const recipes = await req.payload.find({
    collection: "recipes",
    where: { source: { equals: sourceId } },
    limit: 1,
    depth: 1,
    overrideAccess: false,
    req,
  });

  return recipes.docs[0];
}

export async function saveSourceUrl(
  req: PayloadRequest,
  url: string,
): Promise<Recipe> {
  const active = await requireActiveHouseholdMembership(req);
  const householdId = Number(active.householdId);
  const membershipId = Number(active.membershipId);
  const originalUrl = url.trim();
  const normalizedUrl = normalizeSourceUrl(originalUrl);
  const identityKey = `${householdId}:${normalizedUrl}`;
  const existingSources = await req.payload.find({
    collection: "sources",
    where: { normalizedUrl: { equals: normalizedUrl } },
    limit: 1,
    depth: 0,
    overrideAccess: false,
    req,
  });
  const existingSource = existingSources.docs[0];

  if (existingSource) {
    const existingRecipe = await findRecipeBySource(req, existingSource.id);

    if (existingRecipe) {
      return existingRecipe;
    }
  }

  const ownsTransaction = await initTransaction(req);

  try {
    const source =
      existingSource ??
      (await req.payload.create({
        collection: "sources",
        data: {
          household: householdId,
          identityKey,
          normalizedUrl,
          url: originalUrl,
        },
        depth: 0,
        overrideAccess: false,
        req,
      }));
    const recipe = await req.payload.create({
      collection: "recipes",
      data: {
        addedBy: membershipId,
        household: householdId,
        inTryQueue: true,
        source: source.id,
        title: linkOnlyRecipeTitle(normalizedUrl),
      },
      depth: 1,
      overrideAccess: false,
      req,
    });

    if (ownsTransaction) {
      await commitTransaction(req);
    }

    return recipe;
  } catch (error) {
    await killTransaction(req);
    throw error;
  }
}
