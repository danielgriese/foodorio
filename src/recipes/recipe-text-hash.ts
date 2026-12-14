import { createHash } from "node:crypto";

import type { Recipe } from "../payload-types";

/**
 * The member-visible original text of a Recipe and its hash (issue #67).
 * A stored translation keeps the hash it was made from; when the Recipe's
 * hash differs, the translation is stale. Light on imports, so the Recipe
 * collection's read hook can use it.
 */

export type OriginalText = {
  title: string;
  description: string | null;
  notes: string | null;
  ingredients: {
    heading: string | null;
    original: string;
    unit: string | null;
    name: string | null;
    qualifiers: string | null;
  }[];
  steps: { heading: string | null; text: string }[];
};

export function originalText(recipe: Recipe): OriginalText {
  const text = (value: string | null | undefined) => value?.trim() || null;

  return {
    title: recipe.title,
    description: text(recipe.description),
    notes: text(recipe.notes),
    ingredients: (recipe.ingredients ?? []).map((row) => ({
      heading: text(row.heading),
      original: row.original,
      unit: text(row.unit),
      name: text(row.name),
      qualifiers: text(row.qualifiers),
    })),
    steps: (recipe.steps ?? []).map((step) => ({ heading: text(step.heading), text: step.text })),
  };
}

/**
 * The translation rules version. Version 2: unit words are translated.
 * Raise it when a rule change should make every stored translation stale.
 */
export const TRANSLATION_VERSION = 2;

/**
 * The hash of the member-visible original text and the rules version; a
 * change of either makes a translation stale. Version 1 hashed the text
 * alone.
 */
export function recipeTextHash(recipe: Recipe, version: number = TRANSLATION_VERSION): string {
  const text = JSON.stringify(originalText(recipe));
  return createHash("sha256")
    .update(version <= 1 ? text : `v${version}\n${text}`)
    .digest("hex");
}

