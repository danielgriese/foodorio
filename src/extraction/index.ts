import {
  normalizeRecipeContent,
  type RecipeContent,
} from "../recipes/recipe-content";
import {
  hasRecipeContent,
  recipeContentGapWarnings,
} from "../recipes/recipe-savability";
import { extractionAdapters } from "./adapters";
import { readRecipeWebPage, recipeWebsiteAdapter, type RecipeWebPage } from "./adapters/recipe-website";
import { classifyWithModel } from "./llm";
import type {
  ExtractionAdapter,
  ExtractionMethod,
  ExtractionResult,
  FollowUp,
  RecipeClassification,
  SourceInput,
} from "./types";

export type { ExtractionAdapter, ExtractionResult, FollowUp, SourceInput } from "./types";

export type RecipeExtraction = {
  adapter: string;
  content: RecipeContent;
  method: ExtractionMethod;
  warnings: string[];
  /** Set when the Source page is paywalled; content holds no ingredients or steps. */
  access?: "paywalled";
  linkedPage?: { url: string; contentRead: boolean };
  sourceCreator?: string | null;
  followUp?: FollowUp;
  /** Photo Captures: index of the photo that mainly shows the dish. */
  dishPhotoIndex?: number | null;
};

export type ClassifyRecipe = (
  content: RecipeContent,
) => Promise<RecipeClassification | null>;

/**
 * Suggestions fill what the Source did not state: a course, cuisine, or
 * diets the Source names win; suggested tags replace the Source's keyword
 * lists, which are often long and noisy.
 */
function withClassification(
  content: RecipeContent,
  suggestion: RecipeClassification,
): RecipeContent {
  return normalizeRecipeContent({
    ...content,
    course: content.course ?? suggestion.course,
    cuisine: content.cuisine ?? suggestion.cuisine,
    diets: content.diets.length > 0 ? content.diets : suggestion.diets,
    tags: suggestion.tags.length > 0 ? suggestion.tags : content.tags,
  });
}

/**
 * The single Source-processing entry point: selects the adapter for the
 * Source, runs it, and returns normalized draft content plus warnings.
 * Content read without the model (schema.org data, Cookidoo) gets one small
 * classification call. Partial content is kept, with warnings that name
 * what is missing. Throws when the Source yields nothing usable. See
 * ./types.ts.
 */
export async function extractRecipe(
  input: SourceInput,
  adapters: ExtractionAdapter[] = extractionAdapters,
  classify: ClassifyRecipe = classifyWithModel,
): Promise<RecipeExtraction> {
  const adapter = adapters.find((candidate) => candidate.matches(input));

  if (!adapter) {
    throw new Error("Foodorio cannot read this kind of Source yet.");
  }

  return finishExtraction(adapter.name, await adapter.extract(input), classify);
}

/**
 * Reads a recipe page Foodorio's server already fetched (the follow-up
 * search verified it), with the same rules as the recipe-website adapter.
 */
export async function extractFetchedPage(
  page: Omit<RecipeWebPage, "serverFetched">,
  classify: ClassifyRecipe = classifyWithModel,
): Promise<RecipeExtraction> {
  return finishExtraction(
    recipeWebsiteAdapter.name,
    await readRecipeWebPage({ ...page, serverFetched: true }),
    classify,
  );
}

async function finishExtraction(
  adapterName: string,
  result: ExtractionResult,
  classify: ClassifyRecipe,
): Promise<RecipeExtraction> {
  let content = normalizeRecipeContent(result.content);
  const warnings = [...result.warnings];

  if (!result.classified && hasRecipeContent(content)) {
    try {
      const suggestion = await classify(content);
      content = suggestion ? withClassification(content, suggestion) : content;
    } catch {
      // Classification is a suggestion; the Capture works without it.
      warnings.push("Diet, course, and cuisine could not be suggested. Set them yourself.");
    }
  }

  return {
    adapter: adapterName,
    content,
    method: result.method,
    // A paywall message already says why nothing was read and what to do.
    warnings: [
      ...new Set([
        ...warnings,
        ...(result.access === "paywalled" ? [] : recipeContentGapWarnings(content)),
      ]),
    ],
    ...(result.access ? { access: result.access } : {}),
    ...(result.linkedPage ? { linkedPage: result.linkedPage } : {}),
    ...(result.sourceCreator ? { sourceCreator: result.sourceCreator } : {}),
    ...(result.followUp ? { followUp: result.followUp } : {}),
    dishPhotoIndex: result.dishPhotoIndex ?? null,
  };
}
