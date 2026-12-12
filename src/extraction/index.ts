import {
  normalizeRecipeContent,
  type RecipeContent,
} from "../recipes/recipe-content";
import { extractionAdapters } from "./adapters";
import type { ExtractionAdapter, ExtractionMethod, SourceInput } from "./types";

export type { ExtractionAdapter, ExtractionResult, SourceInput } from "./types";

export type RecipeExtraction = {
  adapter: string;
  content: RecipeContent;
  method: ExtractionMethod;
  warnings: string[];
};

/**
 * The single Source-processing entry point: selects the adapter for the
 * Source, runs it, and returns normalized draft content plus warnings.
 * Throws when the Source yields nothing usable. See ./types.ts.
 */
export async function extractRecipe(
  input: SourceInput,
  adapters: ExtractionAdapter[] = extractionAdapters,
): Promise<RecipeExtraction> {
  const adapter = adapters.find((candidate) => candidate.matches(input));

  if (!adapter) {
    throw new Error("Foodorio cannot read this kind of Source yet.");
  }

  const result = await adapter.extract(input);

  return {
    adapter: adapter.name,
    content: normalizeRecipeContent(result.content),
    method: result.method,
    warnings: [...new Set(result.warnings)],
  };
}
