import {
  commitTransaction,
  initTransaction,
  killTransaction,
  type PayloadRequest,
} from "payload";

import type { Recipe } from "../payload-types";
import {
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";
import { linkOnlyRecipeTitle, normalizeSourceUrl } from "../sources/source-url";
import { type SourceProcessing } from "../sources/source-processing";
import { getTryQueueVisit } from "./try-queue-visits";
import { withRecipeLifecycleTransaction } from "./transactions";

export type RecipeJudgment = "discarded" | "favorite" | "neutral";
export type RecipeLibraryView =
  | "all"
  | "cookedRecently"
  | "discarded"
  | "favorites"
  | "try";
export type RecipeLibraryItem = Omit<
  Recipe,
  "addedBy" | "tryQueueDiscoverySequence"
> & {
  unseen: boolean;
};

function toRecipeLibraryItem(
  recipe: Recipe,
  unseen: boolean,
): RecipeLibraryItem {
  const { addedBy, tryQueueDiscoverySequence, ...item } = recipe;
  void addedBy;
  void tryQueueDiscoverySequence;

  return { ...item, unseen };
}

export async function listRecipeLibrary(
  req: PayloadRequest,
  view: RecipeLibraryView,
  visitId: string,
): Promise<RecipeLibraryItem[]> {
  await requireActiveHouseholdMembership(req);

  if (view === "cookedRecently") {
    const cookings = await req.payload.find({
      collection: "cookings",
      sort: ["-cookedOn", "-createdAt"],
      pagination: false,
      depth: 0,
      overrideAccess: false,
      req,
    });
    const recipeIds = [
      ...new Set(cookings.docs.map(({ recipe }) => relationshipId(recipe))),
    ];

    if (recipeIds.length === 0) {
      return [];
    }

    const recipes = await req.payload.find({
      collection: "recipes",
      where: {
        and: [
          { id: { in: recipeIds } },
          { judgment: { not_equals: "discarded" } },
        ],
      },
      pagination: false,
      depth: 0,
      overrideAccess: false,
      showHiddenFields: true,
      req,
    });
    const recipesById = new Map(
      recipes.docs.map((recipe) => [String(recipe.id), recipe]),
    );

    return recipeIds.flatMap((recipeId) => {
      const recipe = recipesById.get(String(recipeId));

      if (!recipe) {
        return [];
      }

      return [toRecipeLibraryItem(recipe, false)];
    });
  }

  const recipes = await req.payload.find({
    collection: "recipes",
    where:
      view === "try"
        ? {
            and: [
              { inTryQueue: { equals: true } },
              { judgment: { not_equals: "discarded" } },
            ],
          }
        : view === "favorites"
          ? { judgment: { equals: "favorite" } }
          : view === "discarded"
            ? { judgment: { equals: "discarded" } }
            : undefined,
    sort: "-createdAt",
    pagination: false,
    depth: 0,
    overrideAccess: false,
    showHiddenFields: true,
    req,
  });
  const visit =
    view === "try" ? await getTryQueueVisit(req, visitId) : undefined;

  return recipes.docs.map((recipe) => {
    const { addedBy, tryQueueDiscoverySequence } = recipe;
    const unseen = Boolean(
      visit &&
      relationshipId(addedBy) !== visit.membershipId &&
      tryQueueDiscoverySequence !== null &&
      tryQueueDiscoverySequence !== undefined &&
      (!visit.unseenAfterSequence ||
        tryQueueDiscoverySequence > visit.unseenAfterSequence),
    );

    return toRecipeLibraryItem(recipe, unseen);
  });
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
  processing?: SourceProcessing,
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
        judgment: "neutral",
        source: source.id,
        title: linkOnlyRecipeTitle(normalizedUrl),
        titleLookupStatus: "pending",
      },
      depth: 1,
      overrideAccess: false,
      req,
    });

    if (ownsTransaction) {
      await commitTransaction(req);
    }

    if (processing) {
      void processing.process(req, recipe.id).catch((error: unknown) => {
        req.payload.logger.error({
          err: error,
          msg: `Unexpected Source processing failure for Recipe ${recipe.id}.`,
        });
      });
    } else {
      try {
        await req.payload.jobs.queue({
          input: { recipeId: recipe.id },
          overrideAccess: true,
          queue: "source-processing",
          req,
          task: "process-source-title",
        });
      } catch (error) {
        req.payload.logger.error({
          err: error,
          msg: `Could not queue Source processing for Recipe ${recipe.id}.`,
        });

        return req.payload
          .update({
            collection: "recipes",
            id: recipe.id,
            data: { titleLookupStatus: "failed" },
            depth: 1,
            overrideAccess: false,
            req,
          })
          .catch(() => recipe);
      }

      if (process.env.NODE_ENV !== "test") {
        setTimeout(() => {
          void req.payload.jobs.run({
            overrideAccess: true,
            queue: "source-processing",
            silent: true,
          });
        }, 0);
      }
    }

    return recipe;
  } catch (error) {
    await killTransaction(req);
    throw error;
  }
}
