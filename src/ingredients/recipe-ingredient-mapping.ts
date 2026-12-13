import type { CollectionBeforeChangeHook, Payload } from "payload";

import { relationshipId } from "../access/household-access";
import { loadIngredientCatalog, type IngredientCatalog } from "./catalog";
import { type IngredientId, mapIngredientName } from "./ingredient-mapping";
import { memberMessage } from "../i18n/server-messages";

export type IngredientRow = {
  original?: string | null;
  name?: string | null;
  ingredient?: IngredientId | { id: IngredientId } | null;
  ingredientSource?: "auto" | "member" | null;
  [field: string]: unknown;
};

type Mapped = {
  ingredient: IngredientId | null;
  ingredientSource: "auto" | "member" | null;
};

const idOf = (row: IngredientRow): IngredientId | null =>
  row.ingredient ? relationshipId(row.ingredient) : null;

/**
 * Decides the Ingredient of every Recipe ingredient row of a write.
 *
 * - A member's confirmation (or clearing) is kept, for the row they changed
 *   and for unchanged rows of the stored Recipe.
 * - With `trustAutoRows` (a server step decided, see `INGREDIENT_PICKS_CONTEXT`),
 *   a row that arrives as `auto` with an Ingredient keeps it: the exact
 *   mapping or a confident model pick (ADR 0009).
 * - An unchanged row with the same name keeps its automatic mapping.
 * - A new, renamed, or unmapped row is mapped through approved aliases only.
 *
 * Raw wording (`original`, `name`, `qualifiers`) is never touched.
 */
export function mapRecipeIngredientRows<Row extends IngredientRow>(
  rows: Row[],
  previousRows: IngredientRow[],
  catalog: IngredientCatalog,
  { trustAutoRows = false }: { trustAutoRows?: boolean } = {},
): Row[] {
  const previousByOriginal = new Map<string, IngredientRow>();

  for (const previous of previousRows) {
    if (previous.original && !previousByOriginal.has(previous.original)) {
      previousByOriginal.set(previous.original, previous);
    }
  }

  return rows.map((row) => {
    const keep = (mapped: Mapped): Row => ({ ...row, ...mapped });
    const previous = row.original
      ? previousByOriginal.get(row.original)
      : undefined;

    if (row.ingredientSource === "member") {
      const chosen = idOf(row);
      const resolved = chosen === null ? null : catalog.resolve(chosen);

      if (chosen !== null && resolved === null) {
        throw new Error(memberMessage("recipe.ingredientMissing"));
      }

      return keep({ ingredient: resolved, ingredientSource: "member" });
    }

    if (previous?.ingredientSource === "member") {
      const chosen = idOf(previous);

      return keep({
        ingredient: chosen === null ? null : catalog.resolve(chosen),
        ingredientSource: "member",
      });
    }

    if (trustAutoRows && row.ingredientSource === "auto" && idOf(row) !== null) {
      const resolved = catalog.resolve(idOf(row)!);

      if (resolved !== null) {
        return keep({ ingredient: resolved, ingredientSource: "auto" });
      }
    }

    const previousId = previous ? idOf(previous) : null;

    if (previous && previousId !== null && previous.name === row.name) {
      const resolved = catalog.resolve(previousId);

      if (resolved !== null) {
        return keep({ ingredient: resolved, ingredientSource: "auto" });
      }
    }

    const mapped = mapIngredientName(catalog.index, row.name);

    return keep({
      ingredient: mapped,
      ingredientSource: mapped === null ? null : "auto",
    });
  });
}

/**
 * Operation context of a server write whose `auto` rows a server step
 * decided (Capture confirmation, "Suggest Ingredients"). A client cannot
 * send `auto`, so client writes never carry it.
 */
export const INGREDIENT_PICKS_CONTEXT = { ingredientPicks: true } as const;

/**
 * Recipes beforeChange hook: maps Recipe ingredient rows whenever a write
 * carries ingredients (Capture confirmation, Recipe editing). Writes that do
 * not touch ingredients (judgments, Cookings) skip it entirely.
 */
export const mapIngredientsOnWrite: CollectionBeforeChangeHook = async ({
  context,
  data,
  originalDoc,
  req,
}) => {
  if (!Array.isArray(data?.ingredients)) {
    return data;
  }

  data.ingredients = mapRecipeIngredientRows(
    data.ingredients as IngredientRow[],
    (originalDoc?.ingredients ?? []) as IngredientRow[],
    await loadIngredientCatalog(req.payload, req),
    { trustAutoRows: context?.ingredientPicks === true },
  );

  return data;
};

export type BackfillResult = {
  recipes: number;
  recipesUpdated: number;
  rowsMapped: number;
  rowsUnmapped: number;
};

/**
 * Maps the unmapped rows of every stored Recipe. Re-runnable after a catalog
 * change. Keeps raw wording, member choices, and existing mappings.
 */
export async function backfillRecipeIngredients(
  payload: Payload,
): Promise<BackfillResult> {
  const catalog = await loadIngredientCatalog(payload);
  const result: BackfillResult = {
    recipes: 0,
    recipesUpdated: 0,
    rowsMapped: 0,
    rowsUnmapped: 0,
  };
  const recipes = await payload.find({
    collection: "recipes",
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });

  for (const recipe of recipes.docs) {
    result.recipes += 1;
    const rows = (recipe.ingredients ?? []) as IngredientRow[];
    const updates = new Map<number, Mapped>();

    rows.forEach((row, position) => {
      if (row.ingredientSource === "member" || idOf(row) !== null) {
        return;
      }

      const mapped = mapIngredientName(catalog.index, row.name);

      if (mapped !== null) {
        updates.set(position, { ingredient: mapped, ingredientSource: "auto" });
      }
    });
    result.rowsMapped += updates.size;
    result.rowsUnmapped += rows.filter(
      (row, position) => !updates.has(position) && idOf(row) === null,
    ).length;

    if (updates.size === 0) {
      continue;
    }

    await payload.update({
      collection: "recipes",
      id: recipe.id,
      data: {
        ingredients: rows.map((row, position) => ({
          ...row,
          ...updates.get(position),
        })) as never,
      },
      depth: 0,
      overrideAccess: true,
    });
    result.recipesUpdated += 1;
  }

  return result;
}
