/**
 * The single seam for ingredient include/exclude filtering and ingredient
 * facet options in the Recipe library.
 *
 * A filter term is either a catalog Ingredient id (digits only, e.g. "42")
 * or free text. An id term matches Recipe ingredient rows mapped to that
 * Ingredient (merged Ingredients already resolved by the caller). A free
 * text term matches as a whole word in the row's parsed name, original
 * wording or catalog label, so unmapped rows stay findable. Facet options
 * are catalog Ingredients only.
 */

export type FilterIngredient = {
  name?: string | null;
  original?: string | null;
  /** The resolved catalog Ingredient id, when the row is mapped. */
  ingredientId?: string | null;
  /** The catalog label of that Ingredient. */
  ingredientLabel?: string | null;
  /** The catalog key and category of that Ingredient. */
  ingredientKey?: string | null;
  ingredientCategory?: string | null;
};

/** Lowercases and strips diacritics so "Jalapeño" matches "jalapeno". */
export function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Whether a filter term names a catalog Ingredient rather than free text. */
export function isIngredientIdTerm(term: string): boolean {
  return /^\d+$/.test(term.trim());
}

/**
 * Whether any of the Recipe's ingredients matches the filter term. A free
 * text term matches as a whole word, so "egg" matches "2 eggs" but not
 * "eggplant".
 */
export function recipeHasIngredient(
  ingredients: readonly FilterIngredient[],
  term: string,
): boolean {
  const trimmed = term.trim();

  if (isIngredientIdTerm(trimmed)) {
    return ingredients.some((row) => row.ingredientId === trimmed);
  }

  const folded = foldText(trimmed);

  if (!folded) {
    return true;
  }

  const pattern = new RegExp(
    `(^|[^\\p{L}])${folded.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(e?s)?($|[^\\p{L}])`,
    "u",
  );

  return ingredients.some(({ name, original, ingredientLabel }) =>
    [name, original, ingredientLabel].some(
      (text) => text && pattern.test(foldText(text)),
    ),
  );
}

/**
 * The distinct ingredient options a Recipe offers to the ingredient facet,
 * as `{ value, label }`: its mapped catalog Ingredients.
 */
export function recipeIngredientOptions(
  ingredients: readonly FilterIngredient[],
): { value: string; label: string }[] {
  const options = new Map<string, string>();

  for (const { ingredientId, ingredientLabel } of ingredients) {
    if (ingredientId && ingredientLabel && !options.has(ingredientId)) {
      options.set(ingredientId, ingredientLabel);
    }
  }

  return [...options].map(([value, label]) => ({ value, label }));
}
