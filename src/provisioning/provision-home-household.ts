import type { Payload } from "payload";

import { replaceAccessKey } from "../household/household-members";
import {
  assertAccessSecret,
  deriveMemberAccessKey,
  MAX_HOUSEHOLD_MEMBERS,
  memberAccessUrl,
  memberSlug,
  parseHouseholdMembers,
} from "./member-access-key";

export const HOME_HOUSEHOLD_KEY = "home-household";

type ProvisionHomeHouseholdOptions = {
  /** Display names, already parsed or raw `HOUSEHOLD_MEMBERS` text. */
  members: string[] | string;
  accessSecret: string;
  origin: string;
};

export type ProvisionedMember = {
  displayName: string;
  /** Absent when the bootstrap did not create the member (removed, full). */
  membershipId?: number | string;
  /** Present only while the member's link is derived from the secret. */
  accessUrl?: string;
  /**
   * created: new membership with a derived link.
   * rotated: the secret changed, so the derived link changed.
   * unchanged: nothing to do.
   * app-managed: the link was created on the Household screen; left alone.
   * removed: the membership was ended; not created again (add it in the app).
   * full: the Household already has the maximum number of members.
   */
  access: "created" | "rotated" | "unchanged" | "app-managed" | "removed" | "full";
};

export type ProvisionedHomeHousehold = {
  householdId: number | string;
  members: ProvisionedMember[];
};

function membershipKey(slug: string) {
  return `${HOME_HOUSEHOLD_KEY}:member:${slug}`;
}

/** A bootstrap membership of this name: `<key>` or an older rejoin `<key>:<n>`. */
function belongsToSlug(provisioningKey: string, slug: string) {
  const base = membershipKey(slug);
  return provisioningKey === base || provisioningKey.startsWith(`${base}:`);
}

/**
 * Bootstraps the one production Household from a list of display names and a
 * secret. Members are managed on the Household screen afterwards, so this
 * only adds what is missing and never takes anything away:
 *
 * - It creates the Household and each listed member that never existed.
 * - It never ends a membership. A name missing from the list changes nothing.
 * - It never creates a removed member again. Add that member in the app.
 * - A new secret rotates only the links that are still derived from the
 *   secret. A link created or renewed on the Household screen stays as it is.
 *
 * Idempotent: re-running with the same input changes nothing.
 */
export async function provisionHomeHousehold(
  payload: Payload,
  { members, accessSecret, origin }: ProvisionHomeHouseholdOptions,
): Promise<ProvisionedHomeHousehold> {
  const names = parseHouseholdMembers(
    Array.isArray(members) ? members.join(",") : members,
  );
  const secret = assertAccessSecret(accessSecret);

  const operators = await payload.count({ collection: "users" });
  if (operators.totalDocs === 0) {
    throw new Error(
      "Create the first Payload operator before provisioning the Household.",
    );
  }

  const existingHousehold = (
    await payload.find({
      collection: "households",
      where: { provisioningKey: { equals: HOME_HOUSEHOLD_KEY } },
      limit: 1,
      depth: 0,
    })
  ).docs[0];
  const household =
    existingHousehold ??
    (await payload.create({
      collection: "households",
      data: { provisioningKey: HOME_HOUSEHOLD_KEY },
    }));

  const allMemberships = (
    await payload.find({
      collection: "household-memberships",
      where: { household: { equals: household.id } },
      depth: 0,
      pagination: false,
    })
  ).docs;
  let activeCount = allMemberships.filter(({ endedAt }) => !endedAt).length;

  const provisioned: ProvisionedMember[] = [];
  for (const displayName of names) {
    const slug = memberSlug(displayName);
    const accessKey = deriveMemberAccessKey(secret, displayName);
    const accessUrl = memberAccessUrl(origin, accessKey);
    const active = allMemberships.find(
      (membership) =>
        !membership.endedAt && memberSlug(membership.displayName) === slug,
    );

    if (!active) {
      if (
        allMemberships.some(({ provisioningKey }) =>
          belongsToSlug(provisioningKey, slug),
        )
      ) {
        provisioned.push({ displayName, access: "removed" });
        continue;
      }
      if (activeCount >= MAX_HOUSEHOLD_MEMBERS) {
        provisioned.push({ displayName, access: "full" });
        continue;
      }

      const membership = await payload.create({
        collection: "household-memberships",
        data: {
          provisioningKey: membershipKey(slug),
          displayName,
          household: household.id,
        },
      });
      await payload.create({
        collection: "product-accesses",
        data: {
          provisioningKey: `${membership.provisioningKey}:access`,
          username: `${membership.provisioningKey}:access`,
          accessKey,
          accessKeySource: "env",
          password: accessKey,
          membership: membership.id,
        },
      });
      activeCount += 1;
      provisioned.push({
        displayName,
        membershipId: membership.id,
        accessUrl,
        access: "created",
      });
      continue;
    }

    const access = (
      await payload.find({
        collection: "product-accesses",
        where: { membership: { equals: active.id } },
        limit: 1,
        depth: 0,
        sort: "createdAt",
        showHiddenFields: true,
      })
    ).docs[0];

    if (!access || access.accessKeySource === "app") {
      provisioned.push({
        displayName,
        membershipId: active.id,
        access: "app-managed",
      });
      continue;
    }

    const rotate = access.accessKey !== accessKey;
    if (rotate) {
      await replaceAccessKey(payload, access.id, { accessKey, source: "env" });
    }
    provisioned.push({
      displayName,
      membershipId: active.id,
      accessUrl,
      access: rotate ? "rotated" : "unchanged",
    });
  }

  return { householdId: household.id, members: provisioned };
}
