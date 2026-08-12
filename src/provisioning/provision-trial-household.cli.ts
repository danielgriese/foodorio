import config from "@payload-config";
import { getPayload } from "payload";

import { provisionTrialHousehold } from "./provision-trial-household";

const payload = await getPayload({ config });
const origin = process.env.APP_ORIGIN ?? "http://localhost:3000";
const alexAccessKey = process.env.TRIAL_MEMBER_ALEX_ACCESS_KEY;
const samAccessKey = process.env.TRIAL_MEMBER_SAM_ACCESS_KEY;

if (!alexAccessKey || !samAccessKey) {
  throw new Error(
    "Set TRIAL_MEMBER_ALEX_ACCESS_KEY and TRIAL_MEMBER_SAM_ACCESS_KEY before provisioning.",
  );
}

const accessKeys = { alex: alexAccessKey, sam: samAccessKey };

try {
  const provisioned = await provisionTrialHousehold(payload, {
    accessKeys,
    origin,
  });

  process.stdout.write(
    [
      "Trial Household is ready.",
      ...provisioned.memberships.map(
        (membership, index) =>
          `${membership.displayName}: ${provisioned.accessUrls[index]}`,
      ),
      "",
    ].join("\n"),
  );
} finally {
  await payload.destroy();
}
