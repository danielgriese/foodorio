/**
 * The single seam for ingredient include/exclude filtering and ingredient
 * facet options in the Recipe library.
 *
 * Today an ingredient filter term is matched as text against each Recipe
 * ingredient's parsed name and original wording. When the canonical
 * Ingredient catalog lands (ADR 0004), replace the implementation of this
 * module so that terms are Ingredient ids and matching uses the Recipe
 * ingredient's catalog reference. Callers only pass terms and Recipe
 * ingredients; they do not know how matching works.
 */

type IngredientLike = {
  name?: string | null;
  original?: string | null;
};

/** Lowercases and strips diacritics so "Jalapeño" matches "jalapeno". */
export function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** The key an ingredient filter uses for one Recipe ingredient. */
function ingredientKey(ingredient: IngredientLike): string | null {
  const name = ingredient.name ?? null;

  return name ? foldText(name) : null;
}

/**
 * Whether any of the Recipe's ingredients matches the filter term. A term
 * matches as a whole word inside the parsed name or the original line, so
 * "egg" matches "2 eggs" but not "eggplant".
 */
export function recipeHasIngredient(
  ingredients: readonly IngredientLike[],
  term: string,
): boolean {
  const folded = foldText(term);

  if (!folded) {
    return true;
  }

  const pattern = new RegExp(
    `(^|[^\\p{L}])${folded.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(e?s)?($|[^\\p{L}])`,
    "u",
  );

  return ingredients.some(({ name, original }) =>
    [name, original].some((text) => text && pattern.test(foldText(text))),
  );
}

/**
 * The distinct ingredient options a Recipe offers to the ingredient facet,
 * as `{ value, label }`. Values are what `recipeHasIngredient` accepts.
 */
export function recipeIngredientOptions(
  ingredients: readonly IngredientLike[],
): { value: string; label: string }[] {
  const options = new Map<string, string>();

  for (const ingredient of ingredients) {
    const key = ingredientKey(ingredient);

    // Only clean names make useful options; odd parses stay searchable.
    if (
      key &&
      key.length <= 32 &&
      /^\p{L}[\p{L}\s'-]*$/u.test(key) &&
      !options.has(key)
    ) {
      options.set(key, ingredient.name!.trim());
    }
  }

  return [...options].map(([value, label]) => ({ value, label }));
}
