import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";

import { CATALOG } from "../../src/ingredients/catalog-data";
import { loadIngredientCatalog, syncIngredientCatalog } from "../../src/ingredients/catalog";
import { saveSourceUrl } from "../../src/recipes/recipe-library";

/** The catalog Ingredients the include-mode library uses. */
export const INCLUDE_MODE_INGREDIENTS = ["cabbage", "rice-noodles", "soy-sauce", "chickpeas"];

/**
 * A small Recipe library for "ich habe Spitzkohl, Reisbandnudeln und
 * Sojasoße": Recipes that use all three, two, one, or none of them. Each
 * row is [original wording, catalog key or null for an unmapped row].
 * Used by the include-mode tests and the browser check.
 */
export const INCLUDE_MODE_RECIPES = [
  {
    url: "https://www.chefkoch.de/rezepte/includemode/pad-see-ew.html",
    data: { title: "Pad See Ew", cuisine: "thai", course: "main", totalTimeMinutes: 30 },
    rows: [
      ["200 g Reisbandnudeln", "rice-noodles"],
      ["1/4 Spitzkohl", "cabbage"],
      ["3 EL Sojasoße", "soy-sauce"],
    ],
  },
  {
    url: "https://www.chefkoch.de/rezepte/includemode/asia-krautsalat.html",
    data: { title: "Asia-Krautsalat", cuisine: "chinese", course: "salad", totalTimeMinutes: 15 },
    rows: [
      ["1/2 Spitzkohl", "cabbage"],
      ["2 EL Sojasoße", "soy-sauce"],
      ["1 Stück Ingwer", null],
    ],
  },
  {
    url: "https://www.chefkoch.de/rezepte/includemode/reisnudelsalat.html",
    data: { title: "Reisnudelsalat", cuisine: "vietnamese", course: "salad", totalTimeMinutes: 20 },
    rows: [
      ["150 g Reisbandnudeln", "rice-noodles"],
      ["2 EL Sojasoße", "soy-sauce"],
    ],
  },
  {
    url: "https://www.chefkoch.de/rezepte/includemode/kohlrouladen.html",
    data: { title: "Kohlrouladen", cuisine: "german", course: "main", totalTimeMinutes: 90 },
    rows: [["1 Spitzkohl", "cabbage"]],
  },
  {
    url: "https://www.chefkoch.de/rezepte/includemode/gebratener-reis.html",
    data: { title: "Gebratener Reis", cuisine: "chinese", course: "main", totalTimeMinutes: 25 },
    rows: [
      ["2 EL Sojasoße", "soy-sauce"],
      ["1 Stück Ingwer", null],
    ],
  },
  {
    url: "https://www.chefkoch.de/rezepte/includemode/chana-masala.html",
    data: { title: "Chana Masala", cuisine: "indian", course: "main", totalTimeMinutes: 40 },
    rows: [["1 Dose Kichererbsen", "chickpeas"]],
  },
] as const;

/**
 * Syncs the catalog Ingredients above and saves the Recipes, oldest first,
 * so "newest" lists them in reverse order. Returns Recipe ids by title and
 * Ingredient ids by catalog key.
 */
export async function seedIncludeModeLibrary(
  payload: Payload,
  user: TypedUser,
): Promise<{ recipes: Record<string, number>; ingredients: Record<string, string> }> {
  await syncIngredientCatalog(
    payload,
    CATALOG.filter((entry) => INCLUDE_MODE_INGREDIENTS.includes(entry.key)),
  );

  const catalog = await loadIngredientCatalog(payload);
  const ingredients = Object.fromEntries(
    [...catalog.byId.values()].map((entry) => [entry.key, String(entry.id)]),
  );
  const recipes: Record<string, number> = {};

  for (const recipe of INCLUDE_MODE_RECIPES) {
    const saved = await saveSourceUrl(await createLocalReq({ user }, payload), recipe.url);
    await payload.update({
      collection: "recipes",
      id: saved.id,
      data: {
        ...recipe.data,
        ingredients: recipe.rows.map(([original, key]) => ({
          original,
          name: original.split(" ").at(-1),
          ingredient: key ? Number(ingredients[key]) : null,
          ingredientSource: "member" as const,
        })),
      },
      user,
      overrideAccess: false,
    });
    recipes[recipe.data.title] = Number(saved.id);
  }

  return { recipes, ingredients };
}
