import { createLocalReq, type Payload, type PayloadRequest } from "payload";

import { isModelConfigured } from "../extraction/models";
import type { Recipe } from "../payload-types";
import { APP_LANGUAGES, normalizeLanguageCode } from "./languages";
import {
  defaultRecipeTranslationDeps,
  hasTranslatableText,
  type RecipeTranslationDeps,
  recipeTextHash,
  translateStoredRecipe,
  translationKey,
} from "./recipe-translation";
import { translateEveryLanguage } from "./translate-every-language";

/**
 * Automatic translation: every saved Recipe is translated into every app
 * language (`APP_LANGUAGES`), so no member has to ask for it.
 *
 * Interface:
 * - `queueRecipeTranslations(req, recipe)`: call it after a save that can
 *   change the Recipe's text (Capture confirmation, a written Recipe, an
 *   edit), outside the save's transaction. Starts a durable background run
 *   (src/workflows/recipe-translation.ts). Never throws: a Recipe is saved
 *   also when its translation cannot start.
 * - `finishRecipeTranslations(req, recipeId, queuedAt)`: the run is over.
 * - `translateStoredRecipes(payload, options)`: `npm run recipes:translate`,
 *   for Recipes saved before translation was automatic.
 *
 * `translationQueuedAt` on the Recipe marks a run in progress, so Recipe
 * detail shows "Translating…" and not the "Translate" action. The action
 * stays for a run that failed.
 */
export type StartRecipeTranslations = (recipeId: number, queuedAt: string) => Promise<void>;

// Loaded lazily: the workflow module imports the Payload config, which
// imports the callers of this module.
let startTranslations: StartRecipeTranslations = async (recipeId, queuedAt) => {
  const { startRecipeTranslations } = await import("../workflows/start-recipe-translation");
  await startRecipeTranslations(recipeId, queuedAt);
};

/** Replaces the background translation starter (for tests). */
export function configureRecipeTranslations(starter: StartRecipeTranslations) {
  startTranslations = starter;
}

export async function queueRecipeTranslations(req: PayloadRequest, recipe: Recipe): Promise<void> {
  if (!isModelConfigured() || !hasTranslatableText(recipe)) {
    return;
  }

  const queuedAt = new Date().toISOString();

  try {
    // No hooks and no content change, like the Recipe's language.
    await req.payload.db.updateOne({
      collection: "recipes",
      id: recipe.id,
      data: { translationQueuedAt: queuedAt },
      req,
      returning: false,
    });
    await startTranslations(recipe.id, queuedAt);
  } catch (error) {
    req.payload.logger.error({
      err: error,
      msg: `Could not start the translations of Recipe ${recipe.id}.`,
    });
    await finishRecipeTranslations(req, recipe.id, queuedAt).catch(() => undefined);
  }
}

/** Clears the mark of this run; the mark of a newer run stays. */
export async function finishRecipeTranslations(
  req: PayloadRequest,
  recipeId: number,
  queuedAt: string,
): Promise<void> {
  const marked = await req.payload.count({
    collection: "recipes",
    where: { and: [{ id: { equals: recipeId } }, { translationQueuedAt: { equals: queuedAt } }] },
    overrideAccess: true,
    req,
  });

  if (marked.totalDocs > 0) {
    await req.payload.db.updateOne({
      collection: "recipes",
      id: recipeId,
      data: { translationQueuedAt: null },
      req,
      returning: false,
    });
  }
}

export type TranslateRecipesResult = {
  scanned: number;
  /** Recipes with a translation in every app language already. */
  complete: number;
  /** Recipes with no ingredients and no steps. */
  skippedNoContent: number;
  /** Translations made (one model call each). */
  translated: number;
  failed: number;
  /** Recipes left for a later run because of the limit. */
  remaining: number;
};

/**
 * Translates stored Recipes into every app language. Safe to rerun: a
 * fresh translation is reused without a model call. At most `limit`
 * Recipes per run. A failed translation is tried again by a later run.
 */
export async function translateStoredRecipes(
  payload: Payload,
  {
    deps = defaultRecipeTranslationDeps(),
    limit = 50,
    concurrency = 4,
  }: { deps?: RecipeTranslationDeps; limit?: number; concurrency?: number } = {},
): Promise<TranslateRecipesResult> {
  const result: TranslateRecipesResult = {
    scanned: 0,
    complete: 0,
    skippedNoContent: 0,
    translated: 0,
    failed: 0,
    remaining: 0,
  };
  const [recipes, translations] = await Promise.all([
    payload.find({ collection: "recipes", pagination: false, depth: 0, overrideAccess: true }),
    payload.find({
      collection: "recipe-translations",
      select: { key: true, sourceHash: true },
      pagination: false,
      depth: 0,
      overrideAccess: true,
    }),
  ]);
  const hashes = new Map(translations.docs.map((doc) => [doc.key, doc.sourceHash]));
  const queue: Recipe[] = [];

  for (const recipe of recipes.docs) {
    result.scanned += 1;

    if (!hasTranslatableText(recipe)) {
      result.skippedNoContent += 1;
      continue;
    }

    const hash = recipeTextHash(recipe);
    const complete = APP_LANGUAGES.every(
      (language) =>
        normalizeLanguageCode(recipe.language) === language ||
        hashes.get(translationKey(recipe.id, language)) === hash,
    );

    if (complete) {
      result.complete += 1;
    } else if (queue.length >= limit) {
      result.remaining += 1;
    } else {
      queue.push(recipe);
    }
  }

  const translate = async (recipe: Recipe) => {
    const req = await createLocalReq({}, payload);

    await translateEveryLanguage(APP_LANGUAGES, async (language) => {
      try {
        const run = await translateStoredRecipe(req, recipe.id, language, deps);
        result.translated += run.status === "translated" ? 1 : 0;
        result.failed += run.status === "failed" ? 1 : 0;
        return run;
      } catch (error) {
        result.failed += 1;
        payload.logger.warn({
          err: error,
          msg: `Could not translate Recipe ${recipe.id} into ${language}; a later run retries it.`,
        });
        return { languageCorrected: false };
      }
    });
  };

  for (let start = 0; start < queue.length; start += concurrency) {
    await Promise.all(queue.slice(start, start + concurrency).map(translate));
  }

  return result;
}
