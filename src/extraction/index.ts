import { memberMessage } from "../i18n/server-messages";
import {
  normalizeRecipeContent,
  type RecipeContent,
} from "../recipes/recipe-content";
import {
  hasRecipeContent,
  recipeContentGapWarnings,
} from "../recipes/recipe-savability";
import {
  applyEstimates,
  type EstimableField,
  type RecipeEstimates,
} from "../recipes/recipe-estimates";
import type { InstagramPlayback } from "../sources/instagram-embed";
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
  SourceVideoCandidate,
} from "./types";

export type {
  ExtractionAdapter,
  ExtractionResult,
  FollowUp,
  SourceInput,
  SourceVideoCandidate,
} from "./types";

export type RecipeExtraction = {
  adapter: string;
  /** Source values, with estimates filled in where the Source is silent. */
  content: RecipeContent;
  /** The fields of `content` that hold estimates. */
  estimated: EstimableField[];
  method: ExtractionMethod;
  warnings: string[];
  /** Set when the Source page is paywalled; content holds no ingredients or steps. */
  access?: "paywalled";
  linkedPage?: { url: string; contentRead: boolean };
  sourceCreator?: string | null;
  followUp?: FollowUp;
  /** Photo Captures: index of the photo that mainly shows the dish. */
  dishPhotoIndex?: number | null;
  /** The Source's video file (signed, short-lived URL); see ./types.ts. */
  video?: SourceVideoCandidate;
  /** Whether the post's public embed plays in place; see ./types.ts. */
  instagramPlayback?: InstagramPlayback;
  /** The language of the recipe text (ISO 639-1), when a model call said. */
  language?: string | null;
};

export type ClassifyRecipe = (
  content: RecipeContent,
) => Promise<RecipeClassification | null>;

/**
 * Suggested tags replace the Source's keyword lists, which are often long
 * and noisy. Course, cuisine, diets, occasion, servings, times, and
 * difficulty are estimates: they fill only what the Source did not state.
 */
function withClassification(
  content: RecipeContent,
  suggestion: RecipeClassification,
): { content: RecipeContent; estimates: RecipeEstimates } {
  return {
    content: normalizeRecipeContent({
      ...content,
      tags: suggestion.tags.length > 0 ? suggestion.tags : content.tags,
    }),
    estimates: suggestion.estimates,
  };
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
    throw new Error(memberMessage("capture.unsupportedSource"));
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
  let estimates = result.estimates ?? null;
  let language = result.language ?? null;
  const warnings = [...result.warnings];

  if (!result.classified && hasRecipeContent(content)) {
    try {
      const suggestion = await classify(content);

      if (suggestion) {
        ({ content, estimates } = withClassification(content, suggestion));
        language ??= suggestion.language ?? null;
      }
    } catch {
      // Classification is a suggestion; the Capture works without it.
      warnings.push(
        memberMessage("capture.classificationFailed"),
      );
    }
  }

  // Stated values win; content without ingredients and steps gets none.
  const filled = applyEstimates(content, estimates);

  return {
    adapter: adapterName,
    content: filled.content,
    estimated: filled.estimated,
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
    ...(result.video ? { video: result.video } : {}),
    ...(result.instagramPlayback ? { instagramPlayback: result.instagramPlayback } : {}),
    ...(language ? { language } : {}),
  };
}
