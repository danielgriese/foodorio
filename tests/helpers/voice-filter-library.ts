import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";

import { saveSourceUrl } from "../../src/recipes/recipe-library";

/**
 * A small Recipe library with a value for every voice filter kind: two
 * cuisines, courses, Occasions, diets, tags, and three Source kinds
 * (Cookidoo, Instagram, a website). Used by the voice filter tests and the
 * real-model check.
 */
export const VOICE_FILTER_RECIPES = [
  {
    url: "https://cookidoo.de/recipes/recipe/de-DE/r100001",
    data: {
      title: "Chana Masala",
      cuisine: "indian",
      course: "main",
      occasion: "weekday",
      diets: ["vegetarian", "vegan"],
      tags: ["curry", "one-pot"],
      totalTimeMinutes: 40,
    },
  },
  {
    url: "https://cookidoo.de/recipes/recipe/de-DE/r100002",
    data: {
      title: "Butter Chicken",
      cuisine: "indian",
      course: "main",
      occasion: "weekend",
      diets: [],
      tags: ["curry"],
      totalTimeMinutes: 90,
    },
  },
  {
    url: "https://www.instagram.com/reel/voicefilter1/",
    data: {
      title: "Tiramisu",
      cuisine: "italian",
      course: "dessert",
      occasion: "dinnerParty",
      diets: ["vegetarian"],
      tags: ["no-bake"],
      totalTimeMinutes: 30,
    },
  },
  {
    url: "https://www.chefkoch.de/rezepte/voicefilter/lasagne.html",
    data: {
      title: "Lasagne",
      cuisine: "italian",
      course: "main",
      occasion: "weekend",
      diets: [],
      tags: ["pasta"],
      totalTimeMinutes: 75,
    },
  },
] as const;

export async function seedVoiceFilterLibrary(payload: Payload, user: TypedUser): Promise<void> {
  for (const recipe of VOICE_FILTER_RECIPES) {
    const saved = await saveSourceUrl(await createLocalReq({ user }, payload), recipe.url);
    await payload.update({
      collection: "recipes",
      id: saved.id,
      data: { ...recipe.data, diets: [...recipe.data.diets], tags: [...recipe.data.tags] },
      user,
      overrideAccess: false,
    });
  }
}
