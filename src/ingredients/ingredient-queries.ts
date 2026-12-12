import type { PayloadRequest } from "payload";

import {
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";
import { loadIngredientCatalog, type CatalogIngredient } from "./catalog";
import { normalizeIngredientText } from "./ingredient-mapping";

export type IngredientSummary = {
  id: number;
  label: string;
  labelDe: string;
  labelEn: string;
  category: string;
};

function summary(ingredient: CatalogIngredient): IngredientSummary {
  return {
    id: ingredient.id as number,
    label: ingredient.labelEn,
    labelDe: ingredient.labelDe,
    labelEn: ingredient.labelEn,
    category: ingredient.category,
  };
}

/** Search-as-you-type over Ingredient labels and approved aliases. */
export async function searchIngredients(
  req: PayloadRequest,
  query: string,
  limit = 8,
): Promise<IngredientSummary[]> {
  await requireActiveHouseholdMembership(req);
  const needle = normalizeIngredientText(query);

  if (!needle) {
    return [];
  }

  const catalog = await loadIngredientCatalog(req.payload, req);
  const ranked: { rank: number; ingredient: CatalogIngredient }[] = [];

  for (const ingredient of catalog.byId.values()) {
    let rank = Infinity;

    for (const name of ingredient.names) {
      const normalized = normalizeIngredientText(name);

      if (normalized.startsWith(needle)) {
        rank = Math.min(rank, 0);
      } else if (normalized.split(" ").some((word) => word.startsWith(needle))) {
        rank = Math.min(rank, 1);
      } else if (normalized.includes(needle)) {
        rank = Math.min(rank, 2);
      }
    }

    if (rank !== Infinity) {
      ranked.push({ rank, ingredient });
    }
  }

  return ranked
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.ingredient.labelEn.length - b.ingredient.labelEn.length ||
        a.ingredient.labelEn.localeCompare(b.ingredient.labelEn),
    )
    .slice(0, Math.max(1, Math.min(limit, 25)))
    .map(({ ingredient }) => summary(ingredient));
}

type RecipeIngredientIds = { id: number | string; ingredientIds: Set<string> };

/** The mapped Ingredient ids of every Recipe the member can read. */
async function loadRecipeIngredientIds(
  req: PayloadRequest,
): Promise<{
  recipes: RecipeIngredientIds[];
  resolve: (id: number | string) => number | string | null;
  byId: Map<string, CatalogIngredient>;
}> {
  await requireActiveHouseholdMembership(req);
  const [catalog, recipes] = await Promise.all([
    loadIngredientCatalog(req.payload, req),
    req.payload.find({
      collection: "recipes",
      pagination: false,
      depth: 0,
      overrideAccess: false,
      req,
      select: { ingredients: true },
    }),
  ]);

  return {
    byId: catalog.byId,
    resolve: catalog.resolve,
    recipes: recipes.docs.map((recipe) => ({
      id: recipe.id,
      ingredientIds: new Set(
        (recipe.ingredients ?? []).flatMap((row) => {
          if (!row.ingredient) {
            return [];
          }

          const resolved = catalog.resolve(relationshipId(row.ingredient));
          return resolved === null ? [] : [String(resolved)];
        }),
      ),
    })),
  };
}

/** The Ingredients used in the Household's Recipes, with Recipe counts. */
export async function listHouseholdIngredients(
  req: PayloadRequest,
): Promise<{ ingredient: IngredientSummary; recipeCount: number }[]> {
  const { recipes, byId } = await loadRecipeIngredientIds(req);
  const counts = new Map<string, number>();

  for (const recipe of recipes) {
    for (const id of recipe.ingredientIds) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  return [...counts]
    .flatMap(([id, recipeCount]) => {
      const ingredient = byId.get(id);
      return ingredient ? [{ ingredient: summary(ingredient), recipeCount }] : [];
    })
    .sort(
      (a, b) =>
        b.recipeCount - a.recipeCount ||
        a.ingredient.label.localeCompare(b.ingredient.label),
    );
}

/**
 * Ids of the Household's Recipes that use every `include` Ingredient and none
 * of the `exclude` Ingredients (merged Ingredients count as their target).
 * For the Recipe ingredient include/exclude filter.
 */
export async function recipeIdsWithIngredients(
  req: PayloadRequest,
  include: (number | string)[],
  exclude: (number | string)[] = [],
): Promise<(number | string)[]> {
  const { recipes, resolve } = await loadRecipeIngredientIds(req);
  const wanted = include.map((id) => String(resolve(id) ?? id));
  const unwanted = exclude.map((id) => String(resolve(id) ?? id));

  return recipes
    .filter(
      (recipe) =>
        wanted.every((id) => recipe.ingredientIds.has(id)) &&
        !unwanted.some((id) => recipe.ingredientIds.has(id)),
    )
    .map((recipe) => recipe.id);
}
