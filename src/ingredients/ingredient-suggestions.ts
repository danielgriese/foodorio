import type { PayloadRequest } from "payload";

import { requireActiveHouseholdMembership } from "../access/household-access";
import { loadIngredientCatalog } from "./catalog";
import {
  defaultIngredientPickDeps,
  type IngredientPickDeps,
  mapRowsWithModelPick,
} from "./ingredient-model-pick";
import { INGREDIENT_PICKS_CONTEXT, type IngredientRow } from "./recipe-ingredient-mapping";
import type { IngredientSummary } from "./ingredient-queries";

export const INGREDIENT_SUGGESTION_MESSAGES = {
  off: "Ingredient suggestions are off.",
  failed: "The Ingredient suggestions did not answer. Try again.",
} as const;

export type RecipeIngredientSuggestions = {
  /** Lines mapped now and saved (exact mapping or a confident model pick). */
  mapped: number;
  /** Unsure picks: a Household member confirms or rejects each one. */
  suggestions: { original: string; ingredient: IngredientSummary }[];
};

/**
 * "Suggest Ingredients" for an existing Recipe: the mapping panel's action.
 *
 * Takes the Recipe's rows that have no Ingredient and no member decision,
 * runs the exact mapping, then one model call for the rest. Confident picks
 * are saved at once as `auto` mappings. Unsure picks are returned, not
 * saved: the panel shows them, and the member's choice is saved with the
 * Recipe as a `member` mapping. A line the model leaves at none stays
 * unmapped.
 *
 * Throws member-readable errors: not a member, off, failed.
 */
export async function suggestRecipeIngredients(
  req: PayloadRequest,
  recipeId: number,
  deps: IngredientPickDeps = defaultIngredientPickDeps(),
): Promise<RecipeIngredientSuggestions> {
  await requireActiveHouseholdMembership(req);

  if (!deps.configured) {
    throw new Error(INGREDIENT_SUGGESTION_MESSAGES.off);
  }

  const recipe = await req.payload.findByID({
    collection: "recipes",
    id: recipeId,
    depth: 0,
    overrideAccess: false,
    req,
  });
  const rows = (recipe.ingredients ?? []) as IngredientRow[];
  const catalog = await loadIngredientCatalog(req.payload, req);
  const picked = await mapRowsWithModelPick(rows, catalog, deps);

  if (picked.status === "failed") {
    throw new Error(INGREDIENT_SUGGESTION_MESSAGES.failed);
  }

  const mapped = picked.exact + picked.model;

  if (mapped > 0) {
    await req.payload.update({
      collection: "recipes",
      id: recipe.id,
      data: { ingredients: picked.rows as never },
      depth: 0,
      overrideAccess: false,
      context: INGREDIENT_PICKS_CONTEXT,
      req,
    });
  }

  return {
    mapped,
    suggestions: picked.suggestions.map(({ original, ingredient }) => ({
      original,
      ingredient: {
        id: Number(ingredient.id),
        label: ingredient.labelEn,
        labelDe: ingredient.labelDe,
        labelEn: ingredient.labelEn,
        category: ingredient.category,
      },
    })),
  };
}
