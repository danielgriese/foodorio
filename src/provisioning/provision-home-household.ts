import { randomBytes } from "node:crypto";

import type { Payload } from "payload";

import type { HouseholdMembership } from "../payload-types";
import {
  assertAccessSecret,
  deriveMemberAccessKey,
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
  membershipId: number | string;
  accessUrl: string;
  /** created: new membership; rotated: access key changed; unchanged: nothing to do. */
  access: "created" | "rotated" | "unchanged";
};

export type ProvisionedHomeHousehold = {
  householdId: number | string;
  members: ProvisionedMember[];
  /** Memberships ended because their name left `HOUSEHOLD_MEMBERS`. */
  endedMembers: { displayName: string; membershipId: number | string }[];
};

/** First membership of a name: `home-member:<slug>`; a rejoin adds `:<suffix>`. */
function membershipKeyBase(slug: string) {
  return `${HOME_HOUSEHOLD_KEY}:member:${slug}`;
}

function belongsToSlug(provisioningKey: string, slug: string) {
  const base = membershipKeyBase(slug);
  return provisioningKey === base || provisioningKey.startsWith(`${base}:`);
}

function slugOfProvisioningKey(provisioningKey: string) {
  const prefix = `${HOME_HOUSEHOLD_KEY}:member:`;
  return provisioningKey.startsWith(prefix)
    ? provisioningKey.slice(prefix.length).split(":")[0]
    : undefined;
}

async function findProductAccess(payload: Payload, provisioningKey: string) {
  const result = await payload.find({
    collection: "product-accesses",
    where: { provisioningKey: { equals: provisioningKey } },
    limit: 1,
    depth: 0,
    showHiddenFields: true,
  });

  return result.docs[0];
}

/**
 * Sets a product access's key and drops its sessions, so links and browser
 * sessions of the previous key stop working at once.
 */
async function setAccessKey(
  payload: Payload,
  id: number | string,
  accessKey: string,
) {
  await payload.update({
    collection: "product-accesses",
    id,
    data: { accessKey, password: accessKey },
  });
  await payload.db.updateOne({
    collection: "product-accesses",
    id,
    data: { sessions: [] },
    returning: false,
  });
}

/**
 * Creates or updates the one production Household from a list of display
 * names and a secret. Idempotent: re-running with the same input changes
 * nothing. A new name adds a member, a new secret rotates every access key,
 * and a removed name ends that membership (its Recipes and Cookings stay with
 * the Household) and revokes its access.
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
      limit: 1000,
      depth: 0,
      pagination: false,
    })
  ).docs;
  const activeMemberships = allMemberships.filter(({ endedAt }) => !endedAt);

  const provisioned: ProvisionedMember[] = [];
  for (const displayName of names) {
    const slug = memberSlug(displayName);
    const accessKey = deriveMemberAccessKey(secret, displayName);
    let membership: HouseholdMembership | undefined = activeMemberships.find(
      ({ provisioningKey }) => belongsToSlug(provisioningKey, slug),
    );
    let access: ProvisionedMember["access"] = "unchanged";

    if (!membership) {
      // Rejoining creates a new membership; earlier ones stay ended.
      const previous = allMemberships.filter(({ provisioningKey }) =>
        belongsToSlug(provisioningKey, slug),
      ).length;
      membership = await payload.create({
        collection: "household-memberships",
        data: {
          provisioningKey:
            previous === 0
              ? membershipKeyBase(slug)
              : `${membershipKeyBase(slug)}:${previous + 1}`,
          displayName,
          household: household.id,
        },
      });
      access = "created";
    } else if (membership.displayName !== displayName) {
      membership = await payload.update({
        collection: "household-memberships",
        id: membership.id,
        data: { displayName },
      });
    }

    const accessProvisioningKey = `${membership.provisioningKey}:access`;
    const existingAccess = await findProductAccess(payload, accessProvisioningKey);

    if (!existingAccess) {
      // An earlier, ended membership of this name may still hold the key.
      const stale = (
        await payload.find({
          collection: "product-accesses",
          where: { accessKey: { equals: accessKey } },
          limit: 1,
          depth: 0,
        })
      ).docs[0];
      if (stale) {
        await setAccessKey(payload, stale.id, randomBytes(32).toString("hex"));
      }

      await payload.create({
        collection: "product-accesses",
        data: {
          provisioningKey: accessProvisioningKey,
          username: accessProvisioningKey,
          accessKey,
          password: accessKey,
          membership: membership.id,
        },
      });
      access = "created";
    } else if (existingAccess.accessKey !== accessKey) {
      await setAccessKey(payload, existingAccess.id, accessKey);
      access = "rotated";
    }

    provisioned.push({
      displayName,
      membershipId: membership.id,
      accessUrl: memberAccessUrl(origin, accessKey),
      access,
    });
  }

  const keptSlugs = new Set(names.map(memberSlug));
  const endedMembers: ProvisionedHomeHousehold["endedMembers"] = [];
  for (const membership of activeMemberships) {
    const slug = slugOfProvisioningKey(membership.provisioningKey);
    if (slug === undefined || keptSlugs.has(slug)) {
      continue;
    }

    await payload.update({
      collection: "household-memberships",
      id: membership.id,
      data: { endedAt: new Date().toISOString() },
    });
    const access = await findProductAccess(
      payload,
      `${membership.provisioningKey}:access`,
    );
    if (access) {
      // Nobody knows this random key: the old link stops working.
      await setAccessKey(payload, access.id, randomBytes(32).toString("hex"));
    }
    endedMembers.push({
      displayName: membership.displayName,
      membershipId: membership.id,
    });
  }

  return { householdId: household.id, members: provisioned, endedMembers };
}
