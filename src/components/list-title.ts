/**
 * Lists show a Recipe under its translated title when the server sends one
 * (a stored, fresh translation into the member's language, issue #67);
 * otherwise under its own title. Applied where list data is fetched, so
 * every card, row and label of a list reads one title.
 */
export function withListTitle<Recipe extends { title: string; translatedTitle?: string | null }>(
  recipe: Recipe,
): Recipe {
  return recipe.translatedTitle ? { ...recipe, title: recipe.translatedTitle } : recipe;
}
