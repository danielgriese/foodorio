import { randomBytes, randomUUID } from "node:crypto";

import {
  commitTransaction,
  initTransaction,
  killTransaction,
  type Payload,
  type PayloadRequest,
} from "payload";

import { requireActiveHouseholdMembership } from "../access/household-access";
import { removeShareTokensOf } from "../capture/share-tokens";
import type { HouseholdMembership, ProductAccess } from "../payload-types";
import {
  MAX_HOUSEHOLD_MEMBERS,
  memberSlug,
} from "../provisioning/member-access-key";
import { memberMessage } from "../i18n/server-messages";

/**
 * Household member management for the Household screen: add a member, give a
 * member a new access link, and remove a member.
 *
 * Every operation derives the Household from the caller's active membership
 * (ADR-0002); a caller never names a Household. Every active member has the
 * same authority (ADR-0003).
 *
 * An access link is returned only by the operation that creates it. Foodorio
 * never shows an existing link again: a member who lost a link gets a new one,
 * which ends the old link.
 */

export const MAX_MEMBER_NAME_LENGTH = 40;

const MEMBER_NOT_FOUND = memberMessage("household.memberNotFound");

export type AccessKeySource = NonNullable<ProductAccess["accessKeySource"]>;

/** A member and the access key of their new link (`/enter/<accessKey>`). */
export type MemberAccessLink = {
  membershipId: number;
  displayName: string;
  accessKey: string;
};

/** 32 random bytes (256 bits), URL-safe. */
export function randomAccessKey(): string {
  return randomBytes(32).toString("base64url");
}

/** Two display names with the same key are the same member name. */
export function memberNameKey(displayName: string): string {
  return memberSlug(displayName) || displayName.trim().toLowerCase();
}

/**
 * Sets a product access's key and drops its sessions, so the previous link
 * and browser sessions stop working at once. `keepSessionId` keeps one
 * session: the caller's own, when a member renews their own link.
 */
export async function replaceAccessKey(
  payload: Payload,
  id: number | string,
  {
    accessKey,
    source,
    keepSessionId,
    req,
  }: {
    accessKey: string;
    source: AccessKeySource;
    keepSessionId?: string;
    req?: PayloadRequest;
  },
): Promise<void> {
  const sessions = keepSessionId
    ? ((
        await payload.db.findOne<{
          id: number;
          sessions?: { id: string; createdAt?: string; expiresAt: string }[];
        }>({
          collection: "product-accesses",
          where: { id: { equals: id } },
          req,
        })
      )?.sessions ?? []
      ).filter((session) => session.id === keepSessionId)
    : [];

  await payload.update({
    collection: "product-accesses",
    id,
    data: { accessKey, accessKeySource: source, password: accessKey },
    req,
  });
  await payload.db.updateOne({
    collection: "product-accesses",
    id,
    data: { sessions },
    req,
    returning: false,
  });
}

async function inTransaction<Result>(
  req: PayloadRequest,
  operation: () => Promise<Result>,
): Promise<Result> {
  const ownsTransaction = await initTransaction(req);

  try {
    const result = await operation();
    if (ownsTransaction) {
      await commitTransaction(req);
    }
    return result;
  } catch (error) {
    await killTransaction(req);
    throw error;
  }
}

/**
 * Runs a membership change for the caller's Household in one transaction.
 * It first locks the Household row, so two changes to one Household run one
 * after the other (the member cap and the name check stay correct).
 */
async function changeMembers<Result>(
  req: PayloadRequest,
  change: (context: {
    householdId: number;
    callerMembershipId: number;
    activeMembers: HouseholdMembership[];
  }) => Promise<Result>,
): Promise<Result> {
  return inTransaction(req, async () => {
    const caller = await requireActiveHouseholdMembership(req);
    const householdId = Number(caller.householdId);

    await req.payload.db.updateOne({
      collection: "households",
      id: householdId,
      data: { updatedAt: new Date().toISOString() },
      req,
      returning: false,
    });

    const activeMembers = (
      await req.payload.find({
        collection: "household-memberships",
        where: {
          and: [
            { household: { equals: householdId } },
            { endedAt: { exists: false } },
          ],
        },
        depth: 0,
        pagination: false,
        sort: "createdAt",
        req,
      })
    ).docs;

    return change({
      householdId,
      callerMembershipId: Number(caller.membershipId),
      activeMembers,
    });
  });
}

function accessesOf(req: PayloadRequest, membershipId: number) {
  return req.payload
    .find({
      collection: "product-accesses",
      where: { membership: { equals: membershipId } },
      depth: 0,
      pagination: false,
      sort: "createdAt",
      req,
    })
    .then(({ docs }) => docs);
}

function createAccess(
  req: PayloadRequest,
  membership: HouseholdMembership,
  accessKey: string,
) {
  const provisioningKey = `${membership.provisioningKey}:access:${randomUUID()}`;

  return req.payload.create({
    collection: "product-accesses",
    data: {
      provisioningKey,
      username: provisioningKey,
      accessKey,
      accessKeySource: "app",
      password: accessKey,
      membership: membership.id,
    },
    req,
  });
}

function validDisplayName(raw: string): string {
  const displayName = raw.trim().replace(/\s+/g, " ");

  if (displayName === "") {
    throw new Error(memberMessage("household.nameMissing"));
  }
  if ([...displayName].length > MAX_MEMBER_NAME_LENGTH) {
    throw new Error(
      memberMessage("household.nameTooLong", { max: MAX_MEMBER_NAME_LENGTH }),
    );
  }

  return displayName;
}

/**
 * Adds a member to the caller's Household and returns their access link key.
 * Rejects an empty or too long name, the name of an active member (ignoring
 * case and accents), and a seventh active member.
 */
export async function addHouseholdMember(
  req: PayloadRequest,
  rawDisplayName: string,
): Promise<MemberAccessLink> {
  const displayName = validDisplayName(rawDisplayName);

  return changeMembers(req, async ({ activeMembers, householdId }) => {
    const nameKey = memberNameKey(displayName);
    const sameName = activeMembers.find(
      (member) => memberNameKey(member.displayName) === nameKey,
    );
    if (sameName) {
      throw new Error(memberMessage("household.alreadyMember", { name: sameName.displayName }));
    }
    if (activeMembers.length >= MAX_HOUSEHOLD_MEMBERS) {
      throw new Error(
        memberMessage("household.full", { max: MAX_HOUSEHOLD_MEMBERS }),
      );
    }

    const membership = await req.payload.create({
      collection: "household-memberships",
      data: {
        provisioningKey: `household:${householdId}:member:${randomUUID()}`,
        displayName,
        household: householdId,
      },
      req,
    });
    const accessKey = randomAccessKey();
    await createAccess(req, membership, accessKey);

    return { membershipId: membership.id, displayName, accessKey };
  });
}

/**
 * Gives an active member of the caller's Household a new access link. The
 * previous link stops working and the member's devices are signed out. When
 * a member renews their own link, the device they use stays signed in.
 */
export async function regenerateMemberAccessLink(
  req: PayloadRequest,
  membershipId: number,
): Promise<MemberAccessLink> {
  return changeMembers(req, async ({ activeMembers, callerMembershipId }) => {
    const membership = activeMembers.find(({ id }) => id === membershipId);
    if (!membership) {
      throw new Error(MEMBER_NOT_FOUND);
    }

    const accessKey = randomAccessKey();
    const [access, ...extraAccesses] = await accessesOf(req, membership.id);
    const callerSessionId =
      membership.id === callerMembershipId &&
      access &&
      access.id === req.user?.id
        ? (req.user as { _sid?: string })._sid
        : undefined;

    if (access) {
      await replaceAccessKey(req.payload, access.id, {
        accessKey,
        source: "app",
        keepSessionId: callerSessionId,
        req,
      });
    } else {
      await createAccess(req, membership, accessKey);
    }
    for (const extra of extraAccesses) {
      await replaceAccessKey(req.payload, extra.id, {
        accessKey: randomAccessKey(),
        source: "app",
        req,
      });
    }

    return {
      membershipId: membership.id,
      displayName: membership.displayName,
      accessKey,
    };
  });
}

/**
 * Ends the membership of another active member of the caller's Household.
 * Their access link and sessions stop working at once. Their Recipes and
 * Cookings stay with the Household. A member cannot remove themself, so the
 * last member can never be removed.
 */
export async function removeHouseholdMember(
  req: PayloadRequest,
  membershipId: number,
): Promise<boolean> {
  return changeMembers(req, async ({ activeMembers, callerMembershipId }) => {
    if (membershipId === callerMembershipId) {
      throw new Error(
        activeMembers.length === 1
          ? memberMessage("household.lastMember")
          : memberMessage("household.cannotRemoveSelf"),
      );
    }

    const membership = activeMembers.find(({ id }) => id === membershipId);
    if (!membership) {
      throw new Error(MEMBER_NOT_FOUND);
    }

    await req.payload.update({
      collection: "household-memberships",
      id: membership.id,
      data: { endedAt: new Date().toISOString() },
      req,
    });
    // Their iPhone Shortcut stops working too.
    await removeShareTokensOf(req, membership.id);
    for (const access of await accessesOf(req, membership.id)) {
      // Nobody knows this random key: the link stops working.
      await replaceAccessKey(req.payload, access.id, {
        accessKey: randomAccessKey(),
        source: "app",
        req,
      });
    }

    return true;
  });
}

