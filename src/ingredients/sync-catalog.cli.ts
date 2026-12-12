import config from "@payload-config";
import { getPayload } from "payload";

import { syncIngredientCatalog } from "./catalog";

const payload = await getPayload({ config });

try {
  const result = await syncIngredientCatalog(payload);

  process.stdout.write(
    `Ingredient catalog v${result.version}: ${result.created} created, ${result.updated} updated, ${result.unchanged} unchanged, ${result.aliasesAdded} aliases added.\n` +
      "Run `npm run ingredients:backfill` to map existing Recipes.\n",
  );
} finally {
  await payload.destroy();
}
