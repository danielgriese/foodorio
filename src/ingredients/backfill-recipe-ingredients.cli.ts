import config from "@payload-config";
import { getPayload } from "payload";

import { backfillRecipeIngredients } from "./recipe-ingredient-mapping";

const payload = await getPayload({ config });

try {
  const result = await backfillRecipeIngredients(payload);

  process.stdout.write(
    `Scanned ${result.recipes} Recipes: ${result.rowsMapped} rows newly mapped in ${result.recipesUpdated} Recipes, ${result.rowsUnmapped} rows remain unmapped.\n`,
  );
} finally {
  await payload.destroy();
}
