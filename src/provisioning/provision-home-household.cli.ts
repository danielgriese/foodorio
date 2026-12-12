import config from "@payload-config";
import { getPayload } from "payload";

import { provisionHomeHousehold } from "./provision-home-household";

const members = process.env.HOUSEHOLD_MEMBERS;
const accessSecret = process.env.HOUSEHOLD_ACCESS_SECRET;
const origin = process.env.APP_ORIGIN ?? "http://localhost:3000";

if (!members || !accessSecret) {
  throw new Error(
    "Set HOUSEHOLD_MEMBERS and HOUSEHOLD_ACCESS_SECRET before provisioning the Household.",
  );
}

const payload = await getPayload({ config });

try {
  const provisioned = await provisionHomeHousehold(payload, {
    members,
    accessSecret,
    origin,
  });

  // Access URLs are credentials: the Vercel build sends stdout to /dev/null.
  process.stdout.write(
    [
      "Household is ready.",
      ...provisioned.members.map(
        ({ displayName, accessUrl, access }) =>
          `${displayName}: ${accessUrl}${access === "unchanged" ? "" : ` (${access})`}`,
      ),
      ...provisioned.endedMembers.map(
        ({ displayName }) => `${displayName}: membership ended, link revoked`,
      ),
      "",
    ].join("\n"),
  );
} finally {
  await payload.destroy();
}
