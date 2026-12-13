import { describe, expect, it } from "vitest";

import type { ExtractionAdapter } from "../../src/extraction";
import { extractRecipe } from "../../src/extraction";
import {
  classificationResult,
  dietsFromConflicts,
  modelExtractionResult,
  type ClassificationOutput,
  type DietConflicts,
  type ExtractedRecipeOutput,
} from "../../src/extraction/llm";
import { DEFAULT_MODEL_ID, isModelConfigured, modelId } from "../../src/extraction/models";
import { mergeVideoRead } from "../../src/extraction/video-reader";
import { isVideoReadConfigured } from "../../src/extraction/video-read-rule";
import { RECIPE_CONTENT_GAP_WARNINGS } from "../../src/recipes/recipe-savability";

const noConflicts: DietConflicts = { vegetarian: [], vegan: [], glutenFree: [], dairyFree: [], lowCarb: [] };

const estimates = {
  servings: null,
  prepTimeMinutes: 10,
  cookTimeMinutes: 20,
  totalTimeMinutes: 30,
  difficulty: "easy" as const,
};

function ingredient(original: string) {
  return { heading: null, original, quantity: null, quantityMax: null, unit: null, name: null, qualifiers: null };
}

/** A caption read by the model: ingredients, no steps, and the model's own gap note. */
const captionOutput: ExtractedRecipeOutput = {
  isRecipe: true,
  language: "de",
  title: "Bouillonkartoffeln",
  description: null,
  servings: null,
  yieldText: null,
  prepTimeMinutes: null,
  cookTimeMinutes: null,
  totalTimeMinutes: null,
  ingredients: [ingredient("1 kg Kartoffeln"), ingredient("750 ml Rinderbrühe"), ingredient("2 EL Butter")],
  steps: [],
  dietConflicts: { ...noConflicts, vegetarian: ["750 ml Rinderbrühe"], vegan: ["750 ml Rinderbrühe", "2 EL Butter"], dairyFree: ["2 EL Butter"], lowCarb: ["1 kg Kartoffeln"] },
  course: "side",
  cuisine: "german",
  occasion: "weekday",
  tags: ["potatoes"],
  estimates,
  difficulty: null,
  creatorName: null,
  warnings: [
    { kind: "missingSteps", text: "Preparation steps are missing from the caption." },
    { kind: "other", text: "Ingredient amounts for the seasoning are not given." },
  ],
};

describe("model warnings", () => {
  it("drops the model's gap note; the app's gap warning goes once the video fills the steps", async () => {
    const caption = await extractRecipe(
      { kind: "url", url: "https://www.instagram.com/reel/GAP1/", normalizedUrl: "https://www.instagram.com/reel/GAP1/" },
      [{ name: "instagram", matches: () => true, extract: async () => modelExtractionResult(captionOutput, 0) } satisfies ExtractionAdapter],
      async () => null,
    );

    expect(caption.warnings).toContain(RECIPE_CONTENT_GAP_WARNINGS.instructions);
    // The text's language comes along, not as content (translation, issue #67).
    expect(caption.language).toBe("de");
    expect(caption.content).not.toHaveProperty("language");
    expect(caption.warnings).toContain("Ingredient amounts for the seasoning are not given.");
    expect(caption.warnings.join(" ")).not.toMatch(/Preparation steps are missing/);

    const merged = mergeVideoRead(caption, {
      content: { title: "Bouillonkartoffeln", steps: [{ text: "Kartoffeln in der Brühe 20 Minuten köcheln." }] },
      estimates: {},
      warnings: [],
    });

    expect(merged.content.steps).toHaveLength(1);
    expect(merged.warnings).not.toContain(RECIPE_CONTENT_GAP_WARNINGS.instructions);
    expect(merged.warnings.join(" ")).not.toMatch(/steps are missing/i);
    expect(merged.warnings).toContain("Ingredient amounts for the seasoning are not given.");
  });
});

describe("diet rule: a diet only when every Ingredient is compatible", () => {
  it("beef-broth potatoes are not vegetarian", () => {
    const result = modelExtractionResult(captionOutput, 0);

    expect(result.estimates?.diets).toEqual(["glutenFree"]);
  });

  it("floured Saltimbocca is not gluten-free", () => {
    const output: ClassificationOutput = {
      dietConflicts: {
        vegetarian: ["500 g Kalbsschnitzel", "100 g Prosciutto"],
        vegan: ["500 g Kalbsschnitzel", "100 g Prosciutto", "60 g Butter"],
        glutenFree: ["3 EL Mehl"],
        dairyFree: ["60 g Butter"],
        lowCarb: [],
      },
      course: "main",
      cuisine: "italian",
      occasion: "weekday",
      tags: ["veal"],
      estimates,
      language: "DE",
    };

    expect(classificationResult(output, 8).estimates.diets).toEqual(["lowCarb"]);
    // The text's language comes along, normalized (translation, issue #67).
    expect(classificationResult(output, 8).language).toBe("de");
  });

  it("no ingredients, no diet; vegan needs vegetarian", () => {
    expect(dietsFromConflicts(noConflicts, 0)).toEqual([]);
    expect(dietsFromConflicts(null, 3)).toEqual([]);
    expect(dietsFromConflicts({ ...noConflicts, vegetarian: ["Speck"] }, 3)).toEqual([
      "glutenFree",
      "dairyFree",
      "lowCarb",
    ]);
    expect(dietsFromConflicts(noConflicts, 3)).toEqual(["vegetarian", "vegan", "glutenFree", "dairyFree", "lowCarb"]);
  });
});

describe("models", () => {
  it("names one Gemini model per kind of call, each overridable, and one key turns them on", () => {
    expect(modelId("text", {})).toBe(DEFAULT_MODEL_ID);
    expect(modelId("vision", { GEMINI_VISION_MODEL: " gemini-3.8-flash " })).toBe("gemini-3.8-flash");
    expect(modelId("estimates", { GEMINI_VISION_MODEL: "gemini-3.8-flash" })).toBe(DEFAULT_MODEL_ID);
    expect(modelId("video", { GEMINI_VIDEO_MODEL: "" })).toBe(DEFAULT_MODEL_ID);
    expect(modelId("translation", {})).toBe(DEFAULT_MODEL_ID);
    expect(modelId("translation", { GEMINI_TRANSLATION_MODEL: "gemini-3.8-flash" })).toBe("gemini-3.8-flash");

    expect(isModelConfigured({ OPENAI_API_KEY: "x" })).toBe(false);
    expect(isModelConfigured({ GOOGLE_GENERATIVE_AI_API_KEY: "x" })).toBe(true);
    expect(isVideoReadConfigured({ GOOGLE_GENERATIVE_AI_API_KEY: " " })).toBe(false);
  });
});
