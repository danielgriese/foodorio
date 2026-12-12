import config from "@payload-config";
import { getPayload } from "payload";

import { classifyWithModel, isModelExtractionConfigured } from "../extraction/llm";
import { estimateStoredRecipes } from "./estimate-recipes";

/**
 * Fills missing servings, times, difficulty, and Occasion of stored
 * Recipes. Safe to rerun. Usage: npm run recipes:estimate -- --limit 50
 */
const limitArg = process.argv.indexOf("--limit");
const limit = limitArg > -1 ? Number(process.argv[limitArg + 1]) : 50;

if (!isModelExtractionConfigured()) {
  process.stdout.write("Recipe estimates skipped: OPENAI_API_KEY is not set.\n");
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
