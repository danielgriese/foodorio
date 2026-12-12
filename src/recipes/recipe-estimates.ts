import {
  courseFromText,
  cuisineFromText,
  occasionFromText,
} from "./recipe-classification";
import {
  RECIPE_DIETS,
  RECIPE_DIFFICULTIES,
  type RecipeContent,
  type RecipeDiet,
  type RecipeDifficulty,
} from "./recipe-content";

/**
 * Estimates: values the model inferred at Capture because the Source did
 * not state them (Instagram captions rarely state times or servings).
 *
 * - A value the Source states always wins and is never an estimate.
 * - A Recipe or Capture draft keeps ONE list, `estimatedFields`, of the
 *   fields whose current value is an estimate.
 * - When a Household member saves a value that differs from the stored
 *   one, that field leaves the list (`keptEstimates`). The server applies
 *   this rule; the client only mirrors it for display.
 * - Content without ingredients and steps gets no estimates.
 *
 * Tags are suggestions too, but they are never listed.
 */
export const ESTIMABLE_FIELDS = [
  "servings",
  "prepTimeMinutes",
  "cookTimeMinutes",
  "totalTimeMinutes",
  "difficulty",
  "occasion",
  "course",
  "cuisine",
  "diets",
] as const;
export type EstimableField = (typeof ESTIMABLE_FIELDS)[number];

export const ESTIMABLE_FIELD_LABELS: Record<EstimableField, string> = {
  servings: "Servings",
  prepTimeMinutes: "Preparation time",
  cookTimeMinutes: "Cooking time",
  totalTimeMinutes: "Total time",
  difficulty: "Difficulty",
  occasion: "Occasion",
  course: "Course",
  cuisine: "Cuisine",
  diets: "Diets",
};

export type RecipeEstimates = {
  [Field in EstimableField]?: RecipeContent[Field] | null;
};

function positiveWhole(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : null;
}

/** Cleans untrusted model output into preset values; unusable values drop. */
export function normalizeEstimates(input: Record<string, unknown> | null | undefined): RecipeEstimates {
  const raw = input ?? {};
  const estimates: RecipeEstimates = {
    servings: positiveWhole(raw.servings),
    prepTimeMinutes: positiveWhole(raw.prepTimeMinutes),
    cookTimeMinutes: positiveWhole(raw.cookTimeMinutes),
    totalTimeMinutes: positiveWhole(raw.totalTimeMinutes),
    difficulty: (RECIPE_DIFFICULTIES as readonly string[]).includes(String(raw.difficulty))
      ? (raw.difficulty as RecipeDifficulty)
      : null,
    occasion: occasionFromText(raw.occasion),
    course: courseFromText(raw.course),
    cuisine: cuisineFromText(raw.cuisine),
    diets: Array.isArray(raw.diets)
      ? [
          ...new Set(
            raw.diets.filter((diet): diet is RecipeDiet =>
              (RECIPE_DIETS as readonly string[]).includes(String(diet)),
            ),
          ),
        ]
      : null,
  };

  return Object.fromEntries(
    Object.entries(estimates).filter(([, value]) => !isEmpty(value)),
  ) as RecipeEstimates;
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || (Array.isArray(value) && value.length === 0);
}

function hasContent(content: Pick<RecipeContent, "ingredients" | "steps">): boolean {
  return content.ingredients.length > 0 || content.steps.length > 0;
}

/**
 * Fills the fields the Source left empty with estimates and lists them.
 * Stated values win. Without ingredients and steps nothing is estimated.
 */
export function applyEstimates(
  content: RecipeContent,
  estimates: RecipeEstimates | null | undefined,
): { content: RecipeContent; estimated: EstimableField[] } {
  if (!estimates || !hasContent(content)) {
    return { content, estimated: [] };
  }

  const next = { ...content } as Record<EstimableField, unknown>;
  const estimated: EstimableField[] = [];

  for (const field of ESTIMABLE_FIELDS) {
    const value = estimates[field];

    if (!isEmpty(value) && isEmpty(next[field])) {
      next[field] = value;
      estimated.push(field);
    }
  }

  return { content: next as unknown as RecipeContent, estimated };
}

/** The content as the Source stated it: estimated fields emptied. */
export function withoutEstimates(
  content: RecipeContent,
  estimated: readonly EstimableField[],
): RecipeContent {
  const next = { ...content } as Record<EstimableField, unknown>;

  for (const field of estimated) {
    next[field] = field === "diets" ? [] : null;
  }

  return next as unknown as RecipeContent;
}

/** The estimate values of `content` for the listed fields. */
export function pickEstimates(
  content: RecipeContent,
  estimated: readonly EstimableField[],
): RecipeEstimates {
  return Object.fromEntries(estimated.map((field) => [field, content[field]])) as RecipeEstimates;
}

/** Reads a stored list; unknown names drop. */
export function estimatedFieldsFrom(value: unknown): EstimableField[] {
  return Array.isArray(value)
    ? ESTIMABLE_FIELDS.filter((field) => value.includes(field))
    : [];
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    const left = [...((a as unknown[]) ?? [])].map(String).sort();
    const right = [...((b as unknown[]) ?? [])].map(String).sort();
    return left.length === right.length && left.every((value, index) => value === right[index]);
  }

  return (a ?? null) === (b ?? null);
}

/**
 * The estimates that stay after a Household member saves: a field leaves
 * the list when the saved value differs from the stored one.
 */
export function keptEstimates(
  stored: RecipeContent,
  saved: RecipeContent,
  estimated: readonly EstimableField[],
): EstimableField[] {
  return estimated.filter((field) => sameValue(stored[field], saved[field]));
}

/** Fields the classification call may still fill for a stored Recipe. */
export const BACKFILL_FIELDS = [
  "servings",
  "prepTimeMinutes",
  "cookTimeMinutes",
  "totalTimeMinutes",
  "difficulty",
  "occasion",
] as const satisfies readonly EstimableField[];

/** The backfill fields a stored Recipe leaves empty. */
export function missingBackfillFields(content: RecipeContent): EstimableField[] {
  return BACKFILL_FIELDS.filter((field) => isEmpty(content[field]));
}
