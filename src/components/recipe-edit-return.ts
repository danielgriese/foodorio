/**
 * The Recipe page this tab showed last, in this page load. Every in-app link
 * to the edit screen starts on that Recipe's page, so when it matches, the
 * entry before the edit screen is the Recipe: leaving goes back to it instead
 * of pushing a second copy, and Back on the Recipe then leaves the Recipe.
 * After a full load of the edit screen it is unknown, so leaving replaces.
 */
let shownRecipeId: number | null = null;

export function rememberShownRecipe(recipeId: number) {
  shownRecipeId = recipeId;
}

export function leaveRecipeEdit(
  router: { back(): void; replace(href: string): void },
  recipeId: number,
) {
  if (shownRecipeId === recipeId && window.history.length > 1) router.back();
  else router.replace(`/recipes/${recipeId}`);
}
