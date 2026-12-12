/**
 * The one rule for what a Household member may save as a Recipe (Capture
 * confirmation, Write a recipe, Recipe editing), and for which content
 * gaps a Capture draft warns about.
 *
 * - A title is always required.
 * - Partial content is savable: ingredients without steps, or steps
 *   without ingredients. The missing part is reported as a gap.
 * - A Recipe with no ingredients and no steps is savable only as a link to
 *   its Source, so it needs a Source URL. It is stored as link-only and can
 *   be captured again later ("Capture again" on the Recipe).
 * - Without a Source URL and without content there is nothing to keep.
 */
export type RecipeContentShape = {
  title?: string | null;
  ingredients?: readonly unknown[] | null;
  steps?: readonly unknown[] | null;
  /** The cooking instructions stay at the Source (for example Cookidoo). */
  instructionsHandoff?: boolean | null;
};

export type RecipeContentGap = "ingredients" | "instructions";

export type RecipeSaveProblem = "missingTitle" | "missingContent";

export type RecipeSavability =
  | { savable: false; problems: RecipeSaveProblem[] }
  | {
      savable: true;
      /** No ingredients and no steps: the Recipe is a link to its Source. */
      linkOnly: boolean;
      gaps: RecipeContentGap[];
    };

export const RECIPE_SAVE_PROBLEM_MESSAGES: Record<RecipeSaveProblem, string> = {
  missingTitle: "Add a title.",
  missingContent:
    "Add ingredients or preparation steps. Only a Recipe with a Source link can be saved without them.",
};

export const LINK_ONLY_WARNING =
  "This Recipe has no ingredients or steps. Foodorio saves it as a link to its Source.";

/** Draft warnings that name what extraction did not find. */
export const RECIPE_CONTENT_GAP_WARNINGS: Record<RecipeContentGap, string> = {
  ingredients: "No ingredients were found. Add them, or save the Recipe without them.",
  instructions:
    "No preparation steps were found. Add them, or save the Recipe without them.",
};

/** The Capture draft warnings for the content gaps of extracted content. */
export function recipeContentGapWarnings(content: RecipeContentShape): string[] {
  if (!hasRecipeContent(content)) {
    return [
      "No ingredients or preparation steps were found. Add them, paste the recipe text, or save the Recipe as a link to its Source.",
    ];
  }

  return recipeContentGaps(content).map((gap) => RECIPE_CONTENT_GAP_WARNINGS[gap]);
}

export function recipeContentGaps(content: RecipeContentShape): RecipeContentGap[] {
  const gaps: RecipeContentGap[] = [];

  if ((content.ingredients ?? []).length === 0) {
    gaps.push("ingredients");
  }

  if ((content.steps ?? []).length === 0 && !content.instructionsHandoff) {
    gaps.push("instructions");
  }

  return gaps;
}

/** Whether the content holds anything to cook from (ingredients or steps). */
export function hasRecipeContent(content: RecipeContentShape): boolean {
  return (content.ingredients ?? []).length > 0 || (content.steps ?? []).length > 0;
}

export function assessRecipeSavability(
  content: RecipeContentShape,
  { hasSourceLink }: { hasSourceLink: boolean },
): RecipeSavability {
  const problems: RecipeSaveProblem[] = [];
  const linkOnly = !hasRecipeContent(content);

  if (!content.title?.trim()) {
    problems.push("missingTitle");
  }

  if (linkOnly && !hasSourceLink) {
    problems.push("missingContent");
  }

  return problems.length > 0
    ? { savable: false, problems }
    : { savable: true, linkOnly, gaps: recipeContentGaps(content) };
}

/** Server guard: returns whether the Recipe is link-only, or throws the member message. */
export function requireSavableRecipe(
  content: RecipeContentShape,
  options: { hasSourceLink: boolean },
): { linkOnly: boolean } {
  const assessment = assessRecipeSavability(content, options);

  if (!assessment.savable) {
    throw new Error(
      assessment.problems.map((problem) => RECIPE_SAVE_PROBLEM_MESSAGES[problem]).join(" "),
    );
  }

  return { linkOnly: assessment.linkOnly };
}
