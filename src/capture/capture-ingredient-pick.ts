import type { PayloadRequest } from "payload";

import type { RecipeExtraction } from "../extraction";
import { loadIngredientCatalog } from "../ingredients/catalog";
import {
  defaultIngredientPickDeps,
  type IngredientPickDeps,
  mapRowsWithModelPick,
} from "../ingredients/ingredient-model-pick";

/**
 * The Capture's Ingredient mapping, after extraction and before the draft
 * is ready: exact mapping first, then one model call for the lines it left
 * unmapped (ADR 0009). Confident picks go onto the draft rows; the
 * confirmation keeps them for lines the member did not change.
 *
 * Unsure picks are not kept: the draft has no field for a suggestion
 * (no migration in this slice). "Suggest Ingredients" in the mapping panel
 * computes them again on request.
 *
 * Never throws and never fails the Capture: any error returns the
 * extraction unchanged. Off without the Gemini key; then the confirmation
 * maps through approved aliases only, as before.
 */
export async function pickCaptureIngredients(
  req: PayloadRequest,
  extraction: RecipeExtraction,
  deps: IngredientPickDeps = defaultIngredientPickDeps(),
): Promise<RecipeExtraction> {
  if (!deps.configured || extraction.content.ingredients.length === 0) {
    return extraction;
  }

  try {
    const catalog = await loadIngredientCatalog(req.payload, req);
    const picked = await mapRowsWithModelPick(extraction.content.ingredients, catalog, deps);

    return {
      ...extraction,
      content: {
        ...extraction.content,
        ingredients: picked.rows.map((row) => ({
          ...row,
          ingredient: row.ingredient == null ? null : Number(row.ingredient),
        })),
      },
    };
  } catch {
    return extraction;
  }
}
