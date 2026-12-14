import { createLocalReq, type PayloadRequest } from "payload";

import { relationshipId } from "../access/household-access";
import { memberLanguageOf } from "../i18n/member-language";
import type { Recipe } from "../payload-types";
import { normalizeLanguageCode } from "./languages";
import { recipeTextHash } from "./recipe-text-hash";

/**
 * The translated title of a Recipe in the signed-in member's language, for
 * every list that shows Recipe titles (issue #67, round 2).
 *
 * Interface:
 * - `translatedTitleOf(req, recipe)`: the title of the stored, fresh
 *   translation into the member's language; null without a member, in the
 *   Recipe's own language, or without a fresh translation.
 *
 * The Recipe field `translatedTitle` (virtual, `src/collections/Recipes.ts`)
 * calls it in its read hook, so the library search, Home, Quick picks, the
 * Meal plan and Recipe detail all get it from one place. The titles of one
 * language load in one query per request (no query per Recipe). A stale
 * translation gives no title, as Recipe detail shows the original then.
 */

type TitleEntry = { title: string; sourceHash: string };

const cache = new WeakMap<object, Promise<{ language: string; titles: Map<string, TitleEntry> } | null>>();

/**
 * The read runs on a request of its own (same user, no transaction, no
 * shared state): Payload reads a document's hooks and relationships in
 * parallel, and parallel queries on one transaction's connection are not
 * allowed. It reads committed data only.
 */
function ownRequest(req: PayloadRequest): Promise<PayloadRequest> {
  return createLocalReq({ user: req.user ?? undefined }, req.payload);
}

async function loadTitles(caller: PayloadRequest) {
  const req = await ownRequest(caller);
  const language = await memberLanguageOf(req);
  if (!language) {
    return null;
  }

  const found = await req.payload.find({
    collection: "recipe-translations",
    where: { language: { equals: language } },
    select: { recipe: true, title: true, sourceHash: true },
    pagination: false,
    depth: 0,
    // Household access applies: a member reads only their Household's.
    overrideAccess: false,
    req,
  });

  return {
    language,
    titles: new Map(
      found.docs.map((doc) => [
        String(relationshipId(doc.recipe)),
        { title: doc.title, sourceHash: doc.sourceHash },
      ]),
    ),
  };
}

/**
 * The titles of one request object: every Recipe of one find operation
 * shares it. (Not keyed by `req.context`: each local API call replaces it.)
 */
function titlesOf(req: PayloadRequest) {
  let titles = cache.get(req);
  if (!titles) {
    titles = loadTitles(req);
    cache.set(req, titles);
  }
  return titles;
}

export async function translatedTitleOf(
  req: PayloadRequest,
  recipe: Partial<Recipe> & { id?: number | string },
): Promise<string | null> {
  if (recipe.id === undefined || recipe.id === null) {
    return null;
  }

  const loaded = await titlesOf(req);
  if (!loaded || normalizeLanguageCode(recipe.language) === loaded.language) {
    return null;
  }

  const entry = loaded.titles.get(String(recipe.id));
  if (!entry || !recipe.title) {
    return null;
  }

  return entry.sourceHash === recipeTextHash(recipe as Recipe) ? entry.title : null;
}
