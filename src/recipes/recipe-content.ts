import { canonicalUnit, parseIngredientLine } from "./ingredient-parser";

/**
 * The editable content of a Recipe, shared by Capture drafts, Source
 * snapshots, Recipes, extraction adapters, and the review/edit forms.
 * Lifecycle state (Try queue, judgment, Cookings) is deliberately absent.
 */
export const RECIPE_DIETS = [
  "vegetarian",
  "vegan",
  "glutenFree",
  "dairyFree",
  "lowCarb",
] as const;
export type RecipeDiet = (typeof RECIPE_DIETS)[number];

export const RECIPE_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type RecipeDifficulty = (typeof RECIPE_DIFFICULTIES)[number];

export type RecipeIngredientContent = {
  /** Optional group heading such as "For the dough". */
  heading?: string | null;
  /** The ingredient line exactly as the Source or member wrote it. */
  original: string;
  quantity?: number | null;
  /** Upper bound of a range such as "2-3". */
  quantityMax?: number | null;
  unit?: string | null;
  name?: string | null;
  /** Form, preparation, or state, e.g. "minced" or "optional". */
  qualifiers?: string | null;
  /** Mapped Ingredient id; set by the server mapping or a member's choice. */
  ingredient?: number | null;
  /** "member" keeps a member's confirmation (or clearing) of the mapping. */
  ingredientSource?: "auto" | "member" | null;
};

export type RecipeStepContent = {
  heading?: string | null;
  text: string;
};

export type RecipeContent = {
  title: string;
  description: string | null;
  /** Original remote image URL from the Source (or a member-supplied URL). */
  imageUrl: string | null;
  servings: number | null;
  yieldText: string | null;
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  totalTimeMinutes: number | null;
  ingredients: RecipeIngredientContent[];
  steps: RecipeStepContent[];
  tags: string[];
  course: string | null;
  cuisine: string | null;
  diets: RecipeDiet[];
  difficulty: RecipeDifficulty | null;
  notes: string | null;
  publisher: string | null;
  creatorName: string | null;
  /** The cooking instructions stay at the Source (for example Cookidoo). */
  instructionsHandoff: boolean;
};

export type PartialRecipeContent = {
  [Key in keyof RecipeContent]?: RecipeContent[Key] | null | undefined;
};

export const EMPTY_RECIPE_CONTENT: RecipeContent = {
  title: "",
  description: null,
  imageUrl: null,
  servings: null,
  yieldText: null,
  prepTimeMinutes: null,
  cookTimeMinutes: null,
  totalTimeMinutes: null,
  ingredients: [],
  steps: [],
  tags: [],
  course: null,
  cuisine: null,
  diets: [],
  difficulty: null,
  notes: null,
  publisher: null,
  creatorName: null,
  instructionsHandoff: false,
};

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned ? cleaned : null;
}

function cleanMultilineText(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const cleaned = value
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleaned ? cleaned : null;
}

function cleanMinutes(value: unknown): number | null {
  const number = typeof value === "string" ? Number(value) : value;

  if (typeof number !== "number" || !Number.isFinite(number) || number <= 0) {
    return null;
  }

  return Math.round(number);
}

function cleanNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function cleanUrl(value: unknown): string | null {
  const text = cleanText(value);

  if (!text) {
    return null;
  }

  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

/**
 * Turns any partial or untrusted content (adapter output, member input, a
 * stored draft) into complete, trimmed RecipeContent. Ingredient lines that
 * carry only their original wording are parsed here.
 */
export function normalizeRecipeContent(
  input: PartialRecipeContent | null | undefined,
): RecipeContent {
  const content = input ?? {};
  const ingredients = (content.ingredients ?? []).flatMap((ingredient) => {
    const original = cleanText(ingredient?.original);

    if (!original) {
      return [];
    }

    const hasParse =
      ingredient.name !== undefined ||
      ingredient.quantity !== undefined ||
      ingredient.unit !== undefined;
    const parsed = hasParse
      ? {
          quantity: cleanNumber(ingredient.quantity),
          quantityMax: cleanNumber(ingredient.quantityMax),
          unit: canonicalUnit(cleanText(ingredient.unit)),
          name: cleanText(ingredient.name),
          qualifiers: cleanText(ingredient.qualifiers),
        }
      : parseIngredientLine(original);

    return [
      {
        heading: cleanText(ingredient.heading),
        original,
        ...parsed,
        ingredient: ingredient.ingredient ?? null,
        ingredientSource:
          ingredient.ingredientSource === "member" ? ("member" as const) : null,
      },
    ];
  });
  const steps = (content.steps ?? []).flatMap((step) => {
    const text = cleanMultilineText(step?.text);
    return text ? [{ heading: cleanText(step.heading), text }] : [];
  });
  const tags = [
    ...new Set(
      (content.tags ?? []).flatMap((tag) => {
        const cleaned = cleanText(tag);
        return cleaned ? [cleaned] : [];
      }),
    ),
  ];
  const diets = [
    ...new Set(
      (content.diets ?? []).filter((diet): diet is RecipeDiet =>
        (RECIPE_DIETS as readonly string[]).includes(String(diet)),
      ),
    ),
  ];
  const difficulty = (RECIPE_DIFFICULTIES as readonly string[]).includes(
    String(content.difficulty),
  )
    ? (content.difficulty as RecipeDifficulty)
    : null;
  const servings = cleanMinutes(content.servings);

  return {
    title: cleanText(content.title) ?? "",
    description: cleanMultilineText(content.description),
    imageUrl: cleanUrl(content.imageUrl),
    servings,
    yieldText: cleanText(content.yieldText),
    prepTimeMinutes: cleanMinutes(content.prepTimeMinutes),
    cookTimeMinutes: cleanMinutes(content.cookTimeMinutes),
    totalTimeMinutes: cleanMinutes(content.totalTimeMinutes),
    ingredients,
    steps,
    tags,
    course: cleanText(content.course),
    cuisine: cleanText(content.cuisine),
    diets,
    difficulty,
    notes: cleanMultilineText(content.notes),
    publisher: cleanText(content.publisher),
    creatorName: cleanText(content.creatorName),
    instructionsHandoff: content.instructionsHandoff === true,
  };
}

export type RecipeContentProblem =
  | "missingTitle"
  | "missingIngredients"
  | "missingInstructions";

/**
 * The objective minimum a Capture must meet before it becomes a Recipe:
 * a title, at least one ingredient, and stored steps or an instructions
 * handoff to the Source.
 */
export function recipeContentProblems(
  content: RecipeContent,
): RecipeContentProblem[] {
  const problems: RecipeContentProblem[] = [];

  if (!content.title) {
    problems.push("missingTitle");
  }

  if (content.ingredients.length === 0) {
    problems.push("missingIngredients");
  }

  if (content.steps.length === 0 && !content.instructionsHandoff) {
    problems.push("missingInstructions");
  }

  return problems;
}

export const RECIPE_CONTENT_PROBLEM_MESSAGES: Record<
  RecipeContentProblem,
  string
> = {
  missingTitle: "Add a title.",
  missingIngredients: "Add at least one ingredient.",
  missingInstructions:
    "Add preparation steps, or mark that the instructions stay at the Source.",
};
