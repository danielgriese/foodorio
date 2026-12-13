import { createHash, randomBytes } from "node:crypto";

import {
  commitTransaction,
  createLocalReq,
  initTransaction,
  killTransaction,
  type Payload,
  type PayloadRequest,
} from "payload";

import {
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";

/**
 * Share tokens for the iPhone "Save to Foodorio" Shortcut.
 *
 * A share token is a personal credential of one Household member. It is not
 * the access key: it cannot sign anyone in, and the only thing that accepts
 * it is POST /api/captures/share, which starts a Capture from a link for the
 * member's Household. Foodorio stores only its SHA-256 hash and shows the
 * token once, when it is created.
 *
 * The member operations (create, remove, status) act for the signed-in
 * member only; a member never manages another member's token.
 */

/** Prefix that makes a share token easy to recognise (and to tell from an access key). */
export const SHARE_TOKEN_PREFIX = "fdo_share_";

export type ShareTokenStatus = {
  createdAt: string;
  lastUsedAt: string | null;
};

export type NewShareToken = ShareTokenStatus & {
  /** Shown once. Foodorio keeps only its hash. */
  token: string;
};

/** 32 random bytes (256 bits), URL-safe, with the share-token prefix. */
export function randomShareToken(): string {
  return `${SHARE_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

/** SHA-256 (hex) of a token. Enough for a 256-bit random value; no salt needed. */
export function hashShareToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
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

function tokenRowsOf(req: PayloadRequest, membershipId: number) {
  return req.payload.find({
    collection: "share-tokens",
    where: { membership: { equals: membershipId } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
  });
}

/**
 * Creates a share token for the signed-in member. A member has at most one:
 * a new token replaces the old one, which stops working at once.
 */
export async function createShareToken(req: PayloadRequest): Promise<NewShareToken> {
  const active = await requireActiveHouseholdMembership(req);
  const membershipId = Number(active.membershipId);
  const token = randomShareToken();

  const row = await inTransaction(req, async () => {
    await req.payload.delete({
      collection: "share-tokens",
      where: { membership: { equals: membershipId } },
      overrideAccess: true,
      req,
    });
    return req.payload.create({
      collection: "share-tokens",
      data: { membership: membershipId, tokenHash: hashShareToken(token) },
      depth: 0,
      overrideAccess: true,
      req,
    });
  });

  return { token, createdAt: row.createdAt, lastUsedAt: null };
}

/** Removes the signed-in member's share token. True if there was one. */
export async function removeShareToken(req: PayloadRequest): Promise<boolean> {
  const active = await requireActiveHouseholdMembership(req);
  const { docs } = await req.payload.delete({
    collection: "share-tokens",
    where: { membership: { equals: Number(active.membershipId) } },
    overrideAccess: true,
    req,
  });

  return docs.length > 0;
}

/** Removes every share token of a member (used when a membership ends). */
export async function removeShareTokensOf(
  req: PayloadRequest,
  membershipId: number,
): Promise<void> {
  await req.payload.delete({
    collection: "share-tokens",
    where: { membership: { equals: membershipId } },
    overrideAccess: true,
    req,
  });
}

/** When the signed-in member's share token was created and last used; null if none. */
export async function shareTokenStatus(req: PayloadRequest): Promise<ShareTokenStatus | null> {
  const active = await requireActiveHouseholdMembership(req);
  const row = (await tokenRowsOf(req, Number(active.membershipId))).docs[0];

  return row ? { createdAt: row.createdAt, lastUsedAt: row.lastUsedAt ?? null } : null;
}

export type ShareTokenMember = {
  /** A request that acts as the member (their product access), for Capture code. */
  req: PayloadRequest;
  householdId: number;
  membershipId: number;
  /** The member's language setting ("de" or "en"); null when not set. */
  language: string | null;
};

/**
 * Finds the member a share token belongs to, by the hash of the token (the
 * database compares hashes, so no secret is compared in code). Null for an
 * unknown, removed, or replaced token, and for a member whose membership
 * ended. Records the time of use.
 */
export async function authenticateShareToken(
  payload: Payload,
  token: string,
): Promise<ShareTokenMember | null> {
  if (!token.startsWith(SHARE_TOKEN_PREFIX) || token.length > 200) {
    return null;
  }

  const row = (
    await payload.find({
      collection: "share-tokens",
      where: { tokenHash: { equals: hashShareToken(token) } },
      depth: 0,
      limit: 1,
      overrideAccess: true,
    })
  ).docs[0];
  if (!row) {
    return null;
  }

  const membershipId = Number(relationshipId(row.membership));
  const membership = await payload
    .findByID({
      collection: "household-memberships",
      id: membershipId,
      depth: 0,
      overrideAccess: true,
    })
    .catch(() => null);
  if (!membership || membership.endedAt) {
    return null;
  }

  const access = (
    await payload.find({
      collection: "product-accesses",
      where: { membership: { equals: membershipId } },
      depth: 0,
      limit: 1,
      sort: "createdAt",
      overrideAccess: true,
    })
  ).docs[0];
  if (!access) {
    return null;
  }

  await payload.update({
    collection: "share-tokens",
    id: row.id,
    data: { lastUsedAt: new Date().toISOString() },
    depth: 0,
    overrideAccess: true,
  });

  const req = await createLocalReq(
    { user: { ...access, collection: "product-accesses" } },
    payload,
  );

  return {
    req,
    householdId: Number(relationshipId(membership.household)),
    membershipId,
    language: membership.language ?? null,
  };
}
