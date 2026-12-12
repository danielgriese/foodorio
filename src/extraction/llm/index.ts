import { openai } from "@ai-sdk/openai";
import { generateText, NoObjectGeneratedError, Output, type UserContent } from "ai";
import { z } from "zod";

import {
  RECIPE_DIETS,
  RECIPE_DIFFICULTIES,
} from "../../recipes/recipe-content";
import type { ExtractionImage, ExtractionResult } from "../types";

/**
 * Model-assisted recipe extraction (Vercel AI SDK + OpenAI). Accepts page
 * text and/or images and returns the same draft shape as the structured-data
 * adapters. Without OPENAI_API_KEY it returns a warning instead of failing.
 */
export const MODEL_NOT_CONFIGURED_WARNING =
  "Model-assisted extraction is not configured, so only basic page data was read.";

/** Vision + structured-output capable model; override with OPENAI_EXTRACTION_MODEL. */
export const EXTRACTION_MODEL_ID =
  process.env.OPENAI_EXTRACTION_MODEL ?? "gpt-6.1-terra";

const nullableString = z.string().nullable();
const nullableNumber = z.number().nullable();

const ExtractedRecipeSchema = z.object({
  isRecipe: z
    .boolean()
    .describe("False when the input does not contain a cookable recipe."),
  title: nullableString,
  description: nullableString,
  servings: nullableNumber,
  yieldText: nullableString,
  prepTimeMinutes: nullableNumber,
  cookTimeMinutes: nullableNumber,
  totalTimeMinutes: nullableNumber,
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
  tags: z.array(z.string()),
  course: nullableString,
  cuisine: nullableString,
  diets: z.array(z.enum(RECIPE_DIETS)),
  difficulty: z.enum(RECIPE_DIFFICULTIES).nullable(),
  creatorName: nullableString,
  warnings: z
    .array(z.string())
    .describe("Short notes about anything missing, unclear, or guessed."),
});

const SYSTEM_PROMPT = `You extract cooking recipes for a household recipe library.
Copy ingredient lines and preparation steps faithfully in the source language; do not translate, invent, or "improve" quantities, temperatures, times, or steps.
Keep each ingredient's original wording in "original" (without list bullets such as "-" or "•") and also split it into quantity, unit, name, and qualifiers when that is unambiguous; otherwise leave those null.
Use null for anything the input does not state. Times are whole minutes. Add a short warning for anything missing or uncertain, written in English (the app's language), even when the recipe is in another language.
The title is the short dish name in the source language, without emojis, hashtags, or marketing phrases.
If the input does not contain a recipe, set isRecipe to false and leave the lists empty, but still give the dish name as title when one is recognizable.`;

export type ModelExtractionInput = {
  /** Page text, a caption, or a member note. */
  text?: string;
  images?: ExtractionImage[];
  /** Context such as the Source URL or page title. */
  hint?: string;
};

/** Recipe content marks a group heading on its first item only. */
function firstOfGroupHeadings<Item extends { heading: string | null }>(items: Item[]): Item[] {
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

  let parsed: z.infer<typeof ExtractedRecipeSchema>;

  try {
    const { output } = await generateText({
      model: openai(EXTRACTION_MODEL_ID),
      output: Output.object({ schema: ExtractedRecipeSchema }),
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
    });
    parsed = output;
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) {
      throw new Error("Model-assisted extraction returned no usable recipe.");
    }
    throw error;
  }

  if (!parsed.isRecipe) {
    return {
      content: { title: parsed.title },
      warnings: ["No recipe was recognized in this Source.", ...parsed.warnings],
      method: "model-assisted",
    };
  }

  const { isRecipe, warnings, ...recipe } = parsed;
  void isRecipe;
  recipe.ingredients = firstOfGroupHeadings(recipe.ingredients);
  recipe.steps = firstOfGroupHeadings(recipe.steps);

  return {
    content: recipe,
    warnings: [
      "Read with model assistance: check quantities and steps carefully.",
      ...warnings,
    ],
    method: "model-assisted",
  };
}
