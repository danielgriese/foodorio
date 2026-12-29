import config from "@payload-config";
import { createLocalReq, getPayload } from "payload";

import { finishRecipeTranslations } from "../recipes/automatic-translation";
import type { AppLanguage } from "../recipes/languages";
import { translateStoredRecipe } from "../recipes/recipe-translation";
import type { LanguageOutcome } from "../recipes/translate-every-language";

async function trustedReq() {
  const payload = await getPayload({ config });
  return createLocalReq({}, payload);
}

/**
 * Translates the Recipe, as it is stored now, into one language. A retry
 * makes no second model call for a translation that was stored. Throws when
 * the translation failed, so the step runtime tries again; an edit during
 * the model call is such a failure, and the retry reads the new text.
 */
export async function translateRecipeStep(
  recipeId: number,
  language: AppLanguage,
): Promise<LanguageOutcome> {
  "use step";
  const run = await translateStoredRecipe(await trustedReq(), recipeId, language);

  if (run.status === "failed") {
    throw new Error(`Recipe ${recipeId} was not translated into ${language}: ${run.error}`);
  }

  return { languageCorrected: run.languageCorrected };
}
translateRecipeStep.maxRetries = 2;

export async function finishRecipeTranslationsStep(recipeId: number, queuedAt: string): Promise<void> {
  "use step";
  await finishRecipeTranslations(await trustedReq(), recipeId, queuedAt);
}
