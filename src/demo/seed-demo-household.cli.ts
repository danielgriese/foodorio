import config from "@payload-config";
import { getPayload } from "payload";

import { todayInTimeZone } from "../recipes/plan-dates";

import { assertLocalDatabase, seedDemoHousehold } from "./seed-demo-household";

assertLocalDatabase(process.env.DATABASE_URL);

const origin = process.env.APP_ORIGIN ?? "http://localhost:3000";
const today = todayInTimeZone(process.env.DEMO_TIME_ZONE ?? "Europe/Berlin");
const payload = await getPayload({ config });

try {
  const result = await seedDemoHousehold(payload, { origin, today });

  process.stdout.write(
    [
      `Demo Household is ready (dates relative to ${today}).`,
      `${result.recipes} Recipes, ${result.cookings} Cookings, ${result.votes} Cook-soon votes, ${result.planned} Planned Recipes.`,
      ...result.accessUrls.map(({ displayName, url }) => `${displayName}: ${url}`),
      "",
    ].join("\n"),
  );
} finally {
  await payload.destroy();
}
