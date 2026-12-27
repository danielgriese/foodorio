import { start } from "workflow/api";

import type { StartRecipeTranslations } from "../recipes/automatic-translation";
import { APP_LANGUAGES } from "../recipes/languages";
import { recipeTranslationWorkflow } from "./recipe-translation";

/** Starts one durable translation run for a saved Recipe. */
export const startRecipeTranslations: StartRecipeTranslations = async (recipeId, queuedAt) => {
  await start(recipeTranslationWorkflow, [recipeId, [...APP_LANGUAGES], queuedAt]);
};
