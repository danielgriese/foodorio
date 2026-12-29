import config from "@payload-config";
import { getPayload } from "payload";

import { isModelConfigured } from "../extraction/models";
import { translateStoredRecipes } from "./automatic-translation";

/**
 * Translates stored Recipes into every app language. Safe to rerun.
 * `payload run` does not pass arguments, so the limit (Recipes per run)
 * comes from the environment:
 * RECIPES_TRANSLATE_LIMIT=50 npm run recipes:translate
 */
const limit = Number(process.env.RECIPES_TRANSLATE_LIMIT ?? 50);

if (!isModelConfigured()) {
  process.stdout.write("Recipe translation skipped: GOOGLE_GENERATIVE_AI_API_KEY is not set.\n");
  process.exit(0);
}

const payload = await getPayload({ config });

try {
  const result = await translateStoredRecipes(payload, {
    limit: Number.isFinite(limit) && limit >= 0 ? limit : 50,
  });

  process.stdout.write(
    `Scanned ${result.scanned} Recipes: ${result.translated} translations made, ${result.failed} failed, ${result.complete} Recipes had them all, ${result.skippedNoContent} have no ingredients or steps, ${result.remaining} left for a later run.\n`,
  );
} finally {
  await payload.destroy();
}
