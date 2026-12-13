import { openai } from "@ai-sdk/openai";
import { generateText, NoObjectGeneratedError, Output, type UserContent } from "ai";
import { z } from "zod";

import {
  MAX_SUGGESTED_TAGS,
  OCCASION_DESCRIPTIONS,
  RECIPE_COURSES,
  RECIPE_CUISINES,
  RECIPE_OCCASIONS,
} from "../../recipes/recipe-classification";
import {
  RECIPE_DIETS,
  RECIPE_DIFFICULTIES,
  type RecipeContent,
} from "../../recipes/recipe-content";
import { normalizeEstimates } from "../../recipes/recipe-estimates";
import type { ExtractionImage, ExtractionResult, RecipeClassification } from "../types";

/**
 * Model-assisted recipe extraction (Vercel AI SDK + OpenAI). Accepts page
 * text and/or images and returns the same draft shape as the structured-data
 * adapters. Without OPENAI_API_KEY it returns a warning instead of failing.
 */
export const NO_RECIPE_RECOGNIZED_WARNING = "No recipe was recognized in this Source.";

export const MODEL_NOT_CONFIGURED_WARNING =
  "Model-assisted extraction is not configured, so only basic page data was read.";

/** Vision + structured-output capable model; override with OPENAI_EXTRACTION_MODEL. */
export const EXTRACTION_MODEL_ID =
  process.env.OPENAI_EXTRACTION_MODEL ?? "gpt-6.1-terra";

const nullableString = z.string().nullable();
const nullableNumber = z.number().nullable();

/**
 * Inferred classification: suggestions the member can change in review.
 * Shared by full extraction and the small classification call.
 */
export const classificationFields = {
  diets: z
    .array(z.enum(RECIPE_DIETS))
    .describe("Every diet the recipe as written satisfies, judged from its ingredients."),
  course: z.enum(RECIPE_COURSES).nullable().describe("The best-fitting course, or null."),
  cuisine: z
    .enum(RECIPE_CUISINES)
    .nullable()
    .describe("The best-fitting cuisine; 'other' if none fits; null if unclear."),
  occasion: z
    .enum(RECIPE_OCCASIONS)
    .nullable()
    .describe("When the recipe suits the household's week; null without ingredients and steps."),
  tags: z
    .array(z.string())
    .describe(`At most ${MAX_SUGGESTED_TAGS} short lower-case tags in English, e.g. "pasta", "one-pot", "quick".`),
  estimates: z
    .object({
      servings: nullableNumber,
      prepTimeMinutes: nullableNumber,
      cookTimeMinutes: nullableNumber,
      totalTimeMinutes: nullableNumber,
      difficulty: z.enum(RECIPE_DIFFICULTIES).nullable(),
    })
    .describe("Good-sense estimates for the values the source does not state; null where the source states the value or nothing sensible follows."),
};

const OCCASION_RULE = RECIPE_OCCASIONS.map(
  (occasion) => `${occasion} (${OCCASION_DESCRIPTIONS[occasion]})`,
).join(", ");

/**
 * The estimate rule (owner decision, issue #49): a real good-sense guess,
 * no hallucination. Stated values win in code as well (applyEstimates).
 */
export const ESTIMATE_RULES = `Estimates: Instagram posts and many other sources state no times or servings. In "estimates", give a good-sense guess for each of servings, prepTimeMinutes, cookTimeMinutes, totalTimeMinutes, and difficulty that the source does not state, as an experienced home cook would judge it:
- Base every estimate only on the ingredients, their amounts, and the method in the input, plus general cooking knowledge (for example, 500 g pasta serves about 4; a braise simmers for hours; dough needs time to rise).
- Ingredients alone are enough: when steps are missing, assume the usual method for the dish these ingredients and the title make, and estimate from it. Ingredients without amounts still allow times and difficulty.
- servings: from the total amounts of the main ingredients.
- prepTimeMinutes: hands-on preparation before cooking. cookTimeMinutes: time on the heat or in the oven, including simmering or baking. totalTimeMinutes: elapsed time from start to ready, including waiting such as marinating, rising, or chilling; at least prep plus cook.
- difficulty: easy, medium, or hard, from the techniques and the number of steps.
- Estimates must agree with every value the source states (for example a stated total time).
- Use null for a value the source states. With no ingredients and no steps, every estimate and the occasion are null; never estimate from a dish name alone. Otherwise give every estimate unless nothing sensible follows from the input.
- Never invent, add, or change ingredients, amounts, or steps.`;

export const CLASSIFICATION_RULES = `Classify the recipe; these are suggestions a household member may change:
- diets: list each diet the recipe as written satisfies (vegetarian: no meat or fish; vegan: no animal products incl. eggs, dairy, honey; glutenFree: no wheat, rye, barley, spelt, regular pasta, bread, or flour; dairyFree: no milk, butter, cream, cheese, yogurt; lowCarb: no pasta, rice, potatoes, bread, flour, or sugar as a main part). Leave a diet out when unsure.
- course and cuisine: pick from the allowed values only.
- occasion: ${OCCASION_RULE}. Judge it from the total time, the effort, and how festive the dish is. Set it whenever there are ingredients or steps.
- tags: at most ${MAX_SUGGESTED_TAGS} short lower-case English tags (main ingredient, dish type, technique, occasion). No hashtags, no diet or cuisine names.`;

const ExtractedRecipeSchema = z.object({
  isRecipe: z
    .boolean()
    .describe("False when the input contains no ingredients and no preparation steps."),
  title: nullableString,
  description: nullableString,
  servings: nullableNumber.describe(
    "Only when the source states it; for a stated range such as 3-4, the larger number. Else estimate it in estimates.",
  ),
  yieldText: nullableString.describe("Only when the source states it."),
  prepTimeMinutes: nullableNumber.describe("Only when the source states it; else estimate it in estimates."),
  cookTimeMinutes: nullableNumber.describe("Only when the source states it; else estimate it in estimates."),
  totalTimeMinutes: nullableNumber.describe("Only when the source states it; else estimate it in estimates."),
  ingredients: z.array(
    z.object({
      heading: nullableString.describe("Group heading, e.g. 'For the dough'."),
      original: z.string().describe("The ingredient line exactly as written."),
      quantity: nullableNumber,
      quantityMax: nullableNumber.describe("Upper bound of a range like 2-3."),
      unit: nullableString,
      name: nullableString,
      qualifiers: nullableString.describe("Preparation or state, e.g. 'minced'."),
    }),
  ),
  steps: z.array(z.object({ heading: nullableString, text: z.string() })),
  ...classificationFields,
  difficulty: z
    .enum(RECIPE_DIFFICULTIES)
    .nullable()
    .describe("Only when the source states it; else estimate it in estimates."),
  creatorName: nullableString,
  warnings: z
    .array(z.string())
    .describe("Short notes about anything missing, unclear, or guessed."),
});

/**
 * Photo input only: which photo mainly shows the finished dish. One small
 * nullable field, so text extraction keeps its schema unchanged.
 */
const DishPhotoSchema = ExtractedRecipeSchema.extend({
  dishPhoto: z
    .number()
    .int()
    .nullable()
    .describe(
      "1-based number of the photo that mainly shows the finished dish (a food picture with little or no text), or null. Never a photo that is mostly printed text.",
    ),
});

const DISH_PHOTO_RULES = `Some photos may show only the finished dish (a food picture with no recipe text). Do not read such a photo as a page, and do not add a warning about it.
Set dishPhoto to the number of the photo that is mainly a picture of the finished dish, or null when no photo is. A page that is mostly text is never the dish photo, even when it has a small picture.`;

const SYSTEM_PROMPT = `You extract cooking recipes for a household recipe library.
Copy ingredient lines and preparation steps faithfully in the source language; do not translate, invent, or "improve" quantities, temperatures, times, or steps.
Keep each ingredient's original wording in "original" (without list bullets such as "-" or "•") and also split it into quantity, unit, name, and qualifiers when that is unambiguous; otherwise leave those null.
Use null for anything the input does not state. Fill servings, yield, times, and difficulty in their own fields only when the source states them; put estimates for the missing ones in "estimates" (rules below). Times are whole minutes. Add a short warning for anything missing or uncertain, written in English (the app's language), even when the recipe is in another language.
The title is the short dish name in the source language, without emojis, hashtags, or marketing phrases.
Keep partial recipes: copy the ingredients even when there are no steps, and the steps even when there are no ingredients.
If the input has neither ingredients nor steps, set isRecipe to false and leave the lists empty, but still give the dish name as title when one is recognizable.
${CLASSIFICATION_RULES}
${ESTIMATE_RULES}`;

export type ModelExtractionInput = {
  /** Page text, a caption, or a member note. */
  text?: string;
  images?: ExtractionImage[];
  /** Context such as the Source URL or page title. */
  hint?: string;
};

/** Recipe content marks a group heading on its first item only. */
export function firstOfGroupHeadings<Item extends { heading: string | null }>(items: Item[]): Item[] {
  return items.map((item, index) =>
    index > 0 && item.heading && item.heading === items[index - 1].heading
      ? { ...item, heading: null }
      : item,
  );
}

export function isModelExtractionConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

export async function extractWithModel(
  input: ModelExtractionInput,
): Promise<ExtractionResult> {
  if (!isModelExtractionConfigured()) {
    return {
      content: {},
      warnings: [MODEL_NOT_CONFIGURED_WARNING],
      method: "model-assisted",
    };
  }

  const content: UserContent = [
    ...(input.images ?? []).map((image) => ({
      type: "file" as const,
      mediaType: image.mediaType,
      data: image.data,
    })),
    {
      type: "text" as const,
      text: [
        input.hint ? `Context: ${input.hint}` : null,
        input.text ? `Source content:\n${input.text}` : null,
        "Extract the recipe.",
      ]
        .filter(Boolean)
        .join("\n\n"),
    },
  ];

  const imageCount = input.images?.length ?? 0;
  let parsed: z.infer<typeof ExtractedRecipeSchema> & { dishPhoto?: number | null };

  try {
    const { output } = await generateText({
      model: openai(EXTRACTION_MODEL_ID),
      output: Output.object({
        schema: imageCount > 0 ? DishPhotoSchema : ExtractedRecipeSchema,
      }),
      system: imageCount > 0 ? `${SYSTEM_PROMPT}\n${DISH_PHOTO_RULES}` : SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
    });
    parsed = output;
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) {
      throw new Error("Model-assisted extraction returned no usable recipe.");
    }
    throw error;
  }

  const { isRecipe, warnings, dishPhoto, ...recipe } = parsed;
  void isRecipe;
  // The model counts photos from 1; anything outside the photos is ignored.
  const dishPhotoIndex =
    dishPhoto != null && dishPhoto >= 1 && dishPhoto <= imageCount ? dishPhoto - 1 : null;

  // Partial content is kept: the model may flag an ingredients-only caption
  // as "not a recipe", but its ingredients are still worth saving.
  if (recipe.ingredients.length === 0 && recipe.steps.length === 0) {
    return {
      content: { title: recipe.title },
      warnings: [NO_RECIPE_RECOGNIZED_WARNING, ...warnings],
      method: "model-assisted",
      dishPhotoIndex,
    };
  }

  recipe.ingredients = firstOfGroupHeadings(recipe.ingredients);
  recipe.steps = firstOfGroupHeadings(recipe.steps);
  // The model infers classification and estimates; they are not Source values.
  const { course, cuisine, diets, occasion, estimates, ...stated } = recipe;

  return {
    content: { ...stated, tags: cleanTags(recipe.tags) },
    estimates: normalizeEstimates({ ...estimates, course, cuisine, diets, occasion }),
    warnings: [
      "Read with model assistance: check quantities and steps carefully.",
      ...warnings,
    ],
    method: "model-assisted",
    classified: true,
    dishPhotoIndex,
  };
}

export function cleanTags(tags: string[]): string[] {
  return [
    ...new Set(
      tags
        .map((tag) => tag.replace(/^#/, "").trim().toLowerCase())
        .filter((tag) => tag && tag.length <= 30),
    ),
  ].slice(0, MAX_SUGGESTED_TAGS);
}

const ClassificationSchema = z.object(classificationFields);
const MAX_CLASSIFICATION_CHARS = 4_000;

function statedValues(
  content: Partial<
    Pick<RecipeContent, "servings" | "prepTimeMinutes" | "cookTimeMinutes" | "totalTimeMinutes" | "difficulty">
  >,
): string {
  const stated = [
    content.servings ? `servings ${content.servings}` : null,
    content.prepTimeMinutes ? `prep ${content.prepTimeMinutes} min` : null,
    content.cookTimeMinutes ? `cook ${content.cookTimeMinutes} min` : null,
    content.totalTimeMinutes ? `total ${content.totalTimeMinutes} min` : null,
    content.difficulty ? `difficulty ${content.difficulty}` : null,
  ].filter(Boolean);

  return stated.length > 0
    ? `Stated by the source: ${stated.join(", ")}.`
    : "The source states no servings, times, or difficulty.";
}

/**
 * One small model call for content read without the model (schema.org
 * data, Cookidoo) and for stored Recipes (`npm run recipes:estimate`):
 * diets, course, cuisine, occasion, tags, and estimates for the servings,
 * times, and difficulty the source does not state. Returns null when the
 * model is not configured.
 */
export async function classifyWithModel(
  content: Pick<RecipeContent, "title" | "ingredients" | "steps" | "description"> &
    Partial<
      Pick<RecipeContent, "servings" | "prepTimeMinutes" | "cookTimeMinutes" | "totalTimeMinutes" | "difficulty">
    >,
  { timeoutMs = 60_000 }: { timeoutMs?: number } = {},
): Promise<RecipeClassification | null> {
  if (!isModelExtractionConfigured()) {
    return null;
  }

  const text = [
    `Title: ${content.title}`,
    statedValues(content),
    content.ingredients.length > 0
      ? `Ingredients:\n${content.ingredients.map((item) => `- ${item.original}`).join("\n")}`
      : null,
    content.steps.length > 0
      ? `Steps:\n${content.steps.map((step) => step.text).join("\n")}`
      : content.description
        ? `Description: ${content.description}`
        : null,
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, MAX_CLASSIFICATION_CHARS);
  const { output } = await generateText({
    model: openai(EXTRACTION_MODEL_ID),
    output: Output.object({ schema: ClassificationSchema }),
    system: `You classify cooking recipes for a household recipe library.\n${CLASSIFICATION_RULES}\n${ESTIMATE_RULES}`,
    messages: [{ role: "user", content: text }],
    abortSignal: AbortSignal.timeout(timeoutMs),
  });
  const { estimates, tags, ...classification } = output;

  return {
    tags: cleanTags(tags),
    estimates: normalizeEstimates({ ...estimates, ...classification }),
  };
}

const CandidateChoiceSchema = z.object({
  index: z
    .number()
    .int()
    .nullable()
    .describe("The number of the page that holds the dish from the caption, or null if none does."),
});

/**
 * One small model call: which of a creator's pages holds the dish the
 * caption shows. Returns null when none does or when the model is not
 * configured. The caller still verifies the page before using it.
 */
export async function chooseRecipeCandidate(
  {
    caption,
    dishName,
    candidates,
  }: { caption: string; dishName: string | null; candidates: { title: string; url: string }[] },
  { timeoutMs = 15_000 }: { timeoutMs?: number } = {},
): Promise<number | null> {
  if (!isModelExtractionConfigured() || candidates.length === 0) {
    return null;
  }

  const { output } = await generateText({
    model: openai(EXTRACTION_MODEL_ID),
    output: Output.object({ schema: CandidateChoiceSchema }),
    system:
      "A household member saw a recipe in an Instagram post. The creator publishes full recipes on a website. Pick the website page that holds the same dish as the post. Answer null when no page clearly is that dish; a wrong page is worse than none.",
    messages: [
      {
        role: "user",
        content: [
          dishName ? `Dish name: ${dishName}` : null,
          `Caption:\n${caption.slice(0, 2_000)}`,
          `Pages:\n${candidates.map((candidate, index) => `${index}. ${candidate.title} — ${candidate.url}`).join("\n")}`,
        ]
          .filter(Boolean)
          .join("\n\n"),
      },
    ],
    abortSignal: AbortSignal.timeout(timeoutMs),
  });

  return output.index !== null && output.index >= 0 && output.index < candidates.length
    ? output.index
    : null;
}
