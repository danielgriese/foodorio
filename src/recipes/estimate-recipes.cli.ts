import config from "@payload-config";
import { getPayload } from "payload";

import { classifyWithModel, isModelExtractionConfigured } from "../extraction/llm";
import { estimateStoredRecipes } from "./estimate-recipes";

/**
 * Fills missing servings, times, difficulty, and Occasion of stored
 * Recipes. Safe to rerun. `payload run` does not pass arguments, so the
 * call limit comes from the environment:
 * RECIPES_ESTIMATE_LIMIT=50 npm run recipes:estimate
 */
const limit = Number(process.env.RECIPES_ESTIMATE_LIMIT ?? 50);

if (!isModelExtractionConfigured()) {
  process.stdout.write("Recipe estimates skipped: GOOGLE_GENERATIVE_AI_API_KEY is not set.\n");
  process.exit(0);
}

const payload = await getPayload({ config });

try {
  const result = await estimateStoredRecipes(payload, {
    classify: (content) => classifyWithModel(content, { timeoutMs: 30_000 }),
    limit: Number.isFinite(limit) && limit >= 0 ? limit : 50,
  });

  process.stdout.write(
    `Scanned ${result.scanned} Recipes: ${result.calls} model calls, ${result.estimated} Recipes got estimates, ${result.complete} had nothing missing, ${result.skippedNoContent} have no ingredients or steps, ${result.failed} failed, ${result.remaining} left for a later run.\n`,
  );
} finally {
  await payload.destroy();
}
