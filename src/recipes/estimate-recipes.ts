import type { Payload } from "payload";

import { recipeContentFromDoc } from "../collections/fields/recipe-content-fields";
import type { ClassifyRecipe } from "../extraction";
import {
  applyEstimates,
  estimatedFieldsFrom,
  missingBackfillFields,
  type RecipeEstimates,
} from "./recipe-estimates";
import { hasRecipeContent } from "./recipe-savability";

/**
 * `npm run recipes:estimate`: fills the missing servings, times,
 * difficulty, and Occasion of stored Recipes with the same small
 * classification call a Capture uses, and records them as estimates.
 *
 * - Idempotent: a Recipe with `estimatesCheckedAt` is skipped. A Recipe
 *   gets it after one call, or at once when nothing is missing.
 * - Bounded: at most `limit` model calls per run (one per Recipe).
 * - Fills only empty fields; a value already stored (stated by the Source
 *   or set by a member) is never changed. Course, cuisine, and diets are
 *   left as they are: they were suggested at Capture already.
 * - Link-only Recipes (no ingredients, no steps) are skipped without a call.
 * - A failed call leaves the Recipe unmarked, so a later run retries it.
 */
export type EstimateRecipesResult = {
  scanned: number;
  /** Recipes that received at least one estimate. */
  estimated: number;
  /** Recipes marked without a call: nothing was missing. */
  complete: number;
  /** Recipes with no ingredients and no steps. */
  skippedNoContent: number;
  /** Model calls made (each costs one classification call). */
  calls: number;
  failed: number;
  /** Recipes left for a later run because of the limit. */
  remaining: number;
};

export async function estimateStoredRecipes(
  payload: Payload,
  {
    classify,
    limit = 50,
    concurrency = 4,
  }: { classify: ClassifyRecipe; limit?: number; concurrency?: number },
): Promise<EstimateRecipesResult> {
  const result: EstimateRecipesResult = {
    scanned: 0,
    estimated: 0,
    complete: 0,
    skippedNoContent: 0,
    calls: 0,
    failed: 0,
    remaining: 0,
  };
  const recipes = await payload.find({
    collection: "recipes",
    where: { estimatesCheckedAt: { exists: false } },
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  const markChecked = (id: number, data: Record<string, unknown> = {}) =>
    payload.update({
      collection: "recipes",
      id,
      data: { ...data, estimatesCheckedAt: new Date().toISOString() },
      depth: 0,
      overrideAccess: true,
    });
  const queue: (() => Promise<void>)[] = [];

  for (const recipe of recipes.docs) {
    result.scanned += 1;
    const content = recipeContentFromDoc(recipe);

    if (!hasRecipeContent(content)) {
      result.skippedNoContent += 1;
      continue;
    }

    const missing = missingBackfillFields(content);

    if (missing.length === 0) {
      result.complete += 1;
      await markChecked(recipe.id);
      continue;
    }

    if (queue.length >= limit) {
      result.remaining += 1;
      continue;
    }

    queue.push(async () => {
      result.calls += 1;

      try {
        const suggestion = await classify(content);

        if (!suggestion) {
          // The model is not configured: leave the Recipe for a later run.
          result.failed += 1;
          return;
        }

        const offered: RecipeEstimates = Object.fromEntries(
          missing.map((field) => [field, suggestion.estimates[field]]),
        );
        const filled = applyEstimates(content, offered);
        const values = Object.fromEntries(
          filled.estimated.map((field) => [field, filled.content[field]]),
        );

        await markChecked(recipe.id, {
          ...values,
          estimatedFields: [
            ...new Set([...estimatedFieldsFrom(recipe.estimatedFields), ...filled.estimated]),
          ],
        });

        if (filled.estimated.length > 0) {
          result.estimated += 1;
        }
      } catch (error) {
        result.failed += 1;
        payload.logger.warn({
          err: error,
          msg: `Could not estimate Recipe ${recipe.id}; a later run retries it.`,
        });
      }
    });
  }

  for (let start = 0; start < queue.length; start += concurrency) {
    await Promise.all(queue.slice(start, start + concurrency).map((task) => task()));
  }

  return result;
}
