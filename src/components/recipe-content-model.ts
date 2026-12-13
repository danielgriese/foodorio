import type { RecipeContentInput } from "@/graphql/generated/graphql";
import type {
  RecipeCourse,
  RecipeCuisine,
  RecipeOccasion,
} from "@/recipes/recipe-classification";
import {
  courseFromText,
  cuisineFromText,
  occasionFromText,
} from "@/recipes/recipe-classification";
import { formatMinutes as formatMinutesText } from "@/i18n/format";
import type { UiLanguage } from "@/i18n/settings";
import type { RecipeDiet, RecipeDifficulty } from "@/recipes/recipe-content";
import { type EstimableField, estimatedFieldsFrom } from "@/recipes/recipe-estimates";

/**
 * Client-side mapping between GraphQL content (Recipe or Capture draft),
 * the editable form state, and RecipeContentInput.
 */
type Maybe<T> = T | null | undefined;

export type ContentSource = {
  title?: Maybe<string>;
  description?: Maybe<string>;
  imageUrl?: Maybe<string>;
  image?: Maybe<{ url?: Maybe<string>; sizes?: Maybe<{ hero?: Maybe<{ url?: Maybe<string> }> }> }>;
  servings?: Maybe<number>;
  yieldText?: Maybe<string>;
  prepTimeMinutes?: Maybe<number>;
  cookTimeMinutes?: Maybe<number>;
  totalTimeMinutes?: Maybe<number>;
  ingredients?: Maybe<
    {
      heading?: Maybe<string>;
      original?: Maybe<string>;
      quantity?: Maybe<number>;
      quantityMax?: Maybe<number>;
      unit?: Maybe<string>;
      name?: Maybe<string>;
      qualifiers?: Maybe<string>;
      ingredient?: Maybe<{ id: number; label?: Maybe<string> }>;
    }[]
  >;
  steps?: Maybe<{ heading?: Maybe<string>; text?: Maybe<string> }[]>;
  tags?: Maybe<string[]>;
  course?: Maybe<string>;
  cuisine?: Maybe<string>;
  occasion?: Maybe<string>;
  diets?: Maybe<string[]>;
  difficulty?: Maybe<string>;
  /** Fields whose value the model estimated (see src/recipes/recipe-estimates.ts). */
  estimatedFields?: Maybe<string[]>;
  notes?: Maybe<string>;
  publisher?: Maybe<string>;
  creatorName?: Maybe<string>;
  instructionsHandoff?: Maybe<boolean>;
};

/** A Household member's mapping choice for one ingredient line (null id clears). */
export type IngredientChoice = { id: number | null; label: string | null };

export type RecipeFormState = {
  /** Member mapping choices keyed by the ingredient line as written. */
  ingredientChoices: Record<string, IngredientChoice>;
  title: string;
  description: string;
  imageUrl: string;
  servings: string;
  yieldText: string;
  prepTimeMinutes: string;
  cookTimeMinutes: string;
  totalTimeMinutes: string;
  /** One ingredient per line; "# Heading" lines start a group. */
  ingredientsText: string;
  /** One step per line; "# Heading" lines start a section. */
  stepsText: string;
  tags: string;
  course: RecipeCourse | "";
  cuisine: RecipeCuisine | "";
  occasion: RecipeOccasion | "";
  diets: RecipeDiet[];
  difficulty: RecipeDifficulty | "";
  notes: string;
  publisher: string;
  creatorName: string;
  instructionsHandoff: boolean;
};

export const DIET_LABELS: Record<RecipeDiet, string> = {
  vegetarian: "Vegetarian",
  vegan: "Vegan",
  glutenFree: "Gluten-free",
  dairyFree: "Dairy-free",
  lowCarb: "Low-carb",
};

export const DIFFICULTY_LABELS: Record<RecipeDifficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

function linesWithHeadings(
  items: { heading?: Maybe<string>; text: string }[],
): string {
  return items
    .flatMap(({ heading, text }) => (heading ? [`# ${heading}`, text] : [text]))
    .join("\n");
}

function parseLinesWithHeadings(text: string): { heading: string | null; text: string }[] {
  const items: { heading: string | null; text: string }[] = [];
  let pendingHeading: string | null = null;

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();

    if (!line) {
      continue;
    }

    if (line.startsWith("#")) {
      pendingHeading = line.replace(/^#+\s*/, "") || null;
      continue;
    }

    items.push({ heading: pendingHeading, text: line });
    pendingHeading = null;
  }

  return items;
}

const numberText = (value: Maybe<number>) =>
  value === null || value === undefined ? "" : String(value);

export function toFormState(source: ContentSource): RecipeFormState {
  return {
    ingredientChoices: {},
    title: source.title ?? "",
    description: source.description ?? "",
    imageUrl: source.imageUrl ?? "",
    servings: numberText(source.servings),
    yieldText: source.yieldText ?? "",
    prepTimeMinutes: numberText(source.prepTimeMinutes),
    cookTimeMinutes: numberText(source.cookTimeMinutes),
    totalTimeMinutes: numberText(source.totalTimeMinutes),
    ingredientsText: linesWithHeadings(
      (source.ingredients ?? []).map((ingredient) => ({
        heading: ingredient.heading,
        text: ingredient.original ?? "",
      })),
    ),
    stepsText: linesWithHeadings(
      (source.steps ?? []).map((step) => ({
        heading: step.heading,
        text: (step.text ?? "").replace(/\s*\n\s*/g, " "),
      })),
    ),
    tags: (source.tags ?? []).join(", "),
    course: courseFromText(source.course) ?? "",
    cuisine: cuisineFromText(source.cuisine) ?? "",
    occasion: occasionFromText(source.occasion) ?? "",
    diets: (source.diets ?? []) as RecipeDiet[],
    difficulty: (source.difficulty ?? "") as RecipeDifficulty | "",
    notes: source.notes ?? "",
    publisher: source.publisher ?? "",
    creatorName: source.creatorName ?? "",
    instructionsHandoff: source.instructionsHandoff === true,
  };
}

/** The ingredient lines (without group headings) of the form text. */
export function ingredientLines(form: RecipeFormState): string[] {
  return parseLinesWithHeadings(form.ingredientsText).map(({ text }) => text);
}

function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function optionalInt(value: string): number | null {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) && number > 0 ? number : null;
}

/**
 * Builds the mutation input. Ingredient lines that are unchanged keep their
 * existing parse; new or edited lines are sent as original wording only so
 * the server parses them.
 */
export function toContentInput(
  form: RecipeFormState,
  previous: ContentSource,
): RecipeContentInput {
  const previousParse = new Map(
    (previous.ingredients ?? []).map((ingredient) => [ingredient.original ?? "", ingredient]),
  );

  return {
    title: form.title.trim(),
    description: optionalText(form.description),
    imageUrl: optionalText(form.imageUrl),
    servings: optionalInt(form.servings),
    yieldText: optionalText(form.yieldText),
    prepTimeMinutes: optionalInt(form.prepTimeMinutes),
    cookTimeMinutes: optionalInt(form.cookTimeMinutes),
    totalTimeMinutes: optionalInt(form.totalTimeMinutes),
    ingredients: parseLinesWithHeadings(form.ingredientsText).map(({ heading, text }) => {
      const parsed = previousParse.get(text);
      const choice = form.ingredientChoices[text];
      const memberChoice = choice
        ? { ingredient: choice.id, ingredientSource: "MEMBER" as const }
        : {};

      return parsed
        ? {
            ...memberChoice,
            heading,
            original: text,
            quantity: parsed.quantity ?? null,
            quantityMax: parsed.quantityMax ?? null,
            unit: parsed.unit ?? null,
            name: parsed.name ?? null,
            qualifiers: parsed.qualifiers ?? null,
          }
        : { ...memberChoice, heading, original: text };
    }),
    steps: parseLinesWithHeadings(form.stepsText).map(({ heading, text }) => ({
      heading,
      text,
    })),
    tags: form.tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    course: form.course || null,
    cuisine: form.cuisine || null,
    occasion: form.occasion || null,
    diets: form.diets,
    difficulty: form.difficulty || null,
    notes: optionalText(form.notes),
    publisher: optionalText(form.publisher),
    creatorName: optionalText(form.creatorName),
    instructionsHandoff: form.instructionsHandoff,
  };
}

/** Whether a field of the content holds a model estimate. */
export function isEstimated(
  source: { estimatedFields?: Maybe<readonly string[]> },
  field: EstimableField,
): boolean {
  return estimatedFieldsFrom(source.estimatedFields).includes(field);
}

/**
 * Whether the form still shows the estimate for a field. It mirrors the
 * server rule: a member's change makes the value their own.
 */
export function showsEstimate(
  form: RecipeFormState,
  source: ContentSource,
  field: EstimableField,
): boolean {
  if (!isEstimated(source, field)) {
    return false;
  }

  const initial = toFormState(source)[field];
  const current = form[field];

  return Array.isArray(initial) && Array.isArray(current)
    ? [...initial].sort().join() === [...current].sort().join()
    : initial === current;
}

/** "~45 min" for an estimate, "45 min" for a stated time. */
export function formatEstimatedMinutes(
  minutes: Maybe<number>,
  estimated: boolean,
  language: UiLanguage,
): string | null {
  const text = formatMinutes(minutes, language);
  return text && estimated ? `~${text}` : text;
}

/** "45 min", "1 h 30 min" ("1 Std. 30 Min." in German); null without a time. */
export function formatMinutes(minutes: Maybe<number>, language: UiLanguage): string | null {
  return minutes ? formatMinutesText(minutes, language) : null;
}

export function heroImageUrl(source: ContentSource): string | null {
  return source.image?.sizes?.hero?.url ?? source.image?.url ?? source.imageUrl ?? null;
}
