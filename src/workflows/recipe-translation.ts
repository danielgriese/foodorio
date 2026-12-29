import type { AppLanguage } from "../recipes/languages";
import { translateEveryLanguage } from "../recipes/translate-every-language";
import { finishRecipeTranslationsStep, translateRecipeStep } from "./recipe-translation-steps";

/**
 * Durable translation of one saved Recipe into every app language, one
 * step per language. A language that fails does not stop the others: the
 * Recipe then keeps its "Translate" action for that language.
 * Started by src/recipes/automatic-translation.ts through
 * `startRecipeTranslations`.
 */
export async function recipeTranslationWorkflow(
  recipeId: number,
  languages: AppLanguage[],
  queuedAt: string,
) {
  "use workflow";

  await translateEveryLanguage(languages, async (language) => {
    try {
      return await translateRecipeStep(recipeId, language);
    } catch {
      // Retries are exhausted.
      return { languageCorrected: false };
    }
  });
  await finishRecipeTranslationsStep(recipeId, queuedAt);
}
