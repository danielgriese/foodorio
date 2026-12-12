/**
 * Prints each Household member's access link, derived from HOUSEHOLD_MEMBERS
 * and HOUSEHOLD_ACCESS_SECRET in an env file. Reads no database.
 *
 *   npm run access:links            # .env.vercel.production.secrets
 *   npm run access:links -- .env    # local development
 *
 * The output holds credentials: send each link only to its member.
 */
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

import {
  assertAccessSecret,
  deriveMemberAccessKey,
  memberAccessUrl,
  parseHouseholdMembers,
} from "../src/provisioning/member-access-key";

const file = process.argv[2] ?? ".env.vercel.production.secrets";

if (!existsSync(file)) {
  throw new Error(`${file} not found. Run ./scripts/set-vercel-env.sh first, or pass .env.`);
}

const env = parseEnv(readFileSync(file, "utf8"));
const members = parseHouseholdMembers(env.HOUSEHOLD_MEMBERS);
const secret = assertAccessSecret(env.HOUSEHOLD_ACCESS_SECRET);
const origin = env.APP_ORIGIN ?? env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

for (const name of members) {
  process.stdout.write(
    `${name}: ${memberAccessUrl(origin, deriveMemberAccessKey(secret, name))}\n`,
  );
}
