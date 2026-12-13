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
import { requireLinkFromText } from "../capture/shared-url";
import { linkOnlyRecipeTitle, normalizeSourceUrl } from "../sources/source-url";
import {
  recipeCookingStats,
  searchRecipeLibrary,
  type RecipeLibraryEntry,
  type RecipeLibraryView,
} from "./recipe-library-search";
import {
  cookSoonFields,
  loadCookSoonVotes,
  removeCookSoonVotes,
  setCookSoonVote,
} from "./cook-soon-votes";
import { loadNextPlannedDates, removeUncookedPlans } from "./meal-plan";
import { withRecipeLifecycleTransaction } from "./transactions";

export type RecipeJudgment = "discarded" | "favorite" | "neutral";
export type { RecipeLibraryView };
export type RecipeLibraryItem = RecipeLibraryEntry;

/** One unfiltered lifecycle view; see `searchRecipeLibrary` for filters. */
export async function listRecipeLibrary(
  req: PayloadRequest,
  view: RecipeLibraryView,
  visitId: string,
): Promise<RecipeLibraryItem[]> {
  const { recipes } = await searchRecipeLibrary(req, { view }, { visitId });

  return recipes;
}

export async function setRecipeJudgment(
  req: PayloadRequest,
  recipeId: number,
  judgment: RecipeJudgment,
): Promise<Recipe> {
  await requireActiveHouseholdMembership(req);
  return withRecipeLifecycleTransaction(req, recipeId, async () => {
    const recipe = await req.payload.findByID({
      collection: "recipes",
      id: recipeId,
      depth: 0,
      overrideAccess: false,
      req,
    });
    const cookings = await req.payload.count({
      collection: "cookings",
      where: { recipe: { equals: recipe.id } },
      overrideAccess: false,
      req,
    });
    if (judgment === "discarded") {
      await removeCookSoonVotes(req, recipe.id);
      await removeUncookedPlans(req, recipe.id);
    }

    const updated = await req.payload.update({
      collection: "recipes",
      id: recipe.id,
      data: {
        inTryQueue: judgment !== "discarded" && cookings.totalDocs === 0,
        judgment,
      },
      context: { allowRecipeLifecycleMutation: true },
      depth: 1,
      overrideAccess: false,
      req,
    });

    return updated;
  });
}

export type RecipeDetail = Recipe & {
  lastCookedOn: string | null;
  cookingCount: number;
  cookSoonVoters: string[];
  cookSoonVotedByMe: boolean;
  plannedOn: string | null;
};

export async function getRecipe(
  req: PayloadRequest,
  recipeId: number,
): Promise<RecipeDetail> {
  await requireActiveHouseholdMembership(req);

  const [recipe, cookingStats, votes, planned] = await Promise.all([
    req.payload.findByID({
      collection: "recipes",
      id: recipeId,
      depth: 0,
      overrideAccess: false,
      req,
    }),
    recipeCookingStats(req, recipeId),
    loadCookSoonVotes(req, recipeId),
    loadNextPlannedDates(req, recipeId),
  ]);

  return {
    ...recipe,
    ...cookingStats,
    ...cookSoonFields(votes.get(String(recipe.id))),
    plannedOn: planned.get(String(recipe.id)) ?? null,
  };
}

/** Gives or removes the caller's Cook-soon vote; returns the Recipe. */
export async function voteCookSoon(
  req: PayloadRequest,
  recipeId: number,
  wanted: boolean,
): Promise<RecipeDetail> {
  await setCookSoonVote(req, recipeId, wanted);

  return getRecipe(req, recipeId);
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

/**
 * Creates a POC-style link-only Recipe stub (no parsed content). Kept for
 * tests and fixtures; the product uses the Capture flow
 * (src/capture/capture-drafts.ts), which can enrich such stubs in place.
 */
export async function saveSourceUrl(
  req: PayloadRequest,
  url: string,
): Promise<Recipe> {
  const active = await requireActiveHouseholdMembership(req);
  const householdId = Number(active.householdId);
  const membershipId = Number(active.membershipId);
  const originalUrl = requireLinkFromText(url);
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
        judgment: "neutral",
        source: source.id,
        title: linkOnlyRecipeTitle(normalizedUrl),
        titleLookupStatus: "failed",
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
