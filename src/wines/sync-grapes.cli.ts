import config from "@payload-config";
import { getPayload } from "payload";

import { syncGrapeCatalog } from "./grape-catalog";

const payload = await getPayload({ config });

try {
  const result = await syncGrapeCatalog(payload);

  process.stdout.write(
    `Grape catalog v${result.version}: ${result.created} created, ${result.updated} updated, ${result.unchanged} unchanged.\n`,
  );
} finally {
  await payload.destroy();
}
