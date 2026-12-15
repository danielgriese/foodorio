import type { PayloadRequest } from "payload";

import { requireActiveHouseholdMembership } from "../access/household-access";

type TryQueueVisit = {
  membershipId: number | string;
  unseenAfterSequence: number | null;
};

function requireVisitId(visitId: string): void {
  if (!visitId.trim() || visitId.length > 128) {
    throw new Error("A valid Try queue visit identity is required.");
  }
}

export async function startTryQueueVisit(
  req: PayloadRequest,
  visitId: string,
): Promise<boolean> {
  requireVisitId(visitId);
  const active = await requireActiveHouseholdMembership(req);
  const [membership, household] = await Promise.all([
    req.payload.findByID({
      collection: "household-memberships",
      id: active.membershipId,
      depth: 0,
      overrideAccess: true,
      req,
    }),
    req.payload.findByID({
      collection: "households",
      id: active.householdId,
      depth: 0,
      overrideAccess: true,
      showHiddenFields: true,
      req,
    }),
  ]);
  const seenThroughSequence = household.lastTryQueueDiscoverySequence ?? 0;
  const priorSeenThroughSequence = membership.tryQueueSeenThroughSequence ?? 0;
  const nextSeenThroughSequence = Math.max(
    priorSeenThroughSequence,
    seenThroughSequence,
  );
  const isSameVisit = membership.tryQueueVisitId === visitId;

  if (isSameVisit && nextSeenThroughSequence === priorSeenThroughSequence) {
    return true;
  }

  await req.payload.update({
    collection: "household-memberships",
    id: active.membershipId,
    data: {
      tryQueueSeenThroughSequence: nextSeenThroughSequence || null,
      tryQueueUnseenAfterSequence: isSameVisit
        ? (membership.tryQueueUnseenAfterSequence ?? null)
        : priorSeenThroughSequence || null,
      tryQueueVisitId: visitId,
    },
    depth: 0,
    overrideAccess: true,
    req,
  });

  return true;
}

export async function getTryQueueVisit(
  req: PayloadRequest,
  visitId: string,
): Promise<TryQueueVisit | undefined> {
  requireVisitId(visitId);
  const active = await requireActiveHouseholdMembership(req);
  const membership = await req.payload.findByID({
    collection: "household-memberships",
    id: active.membershipId,
    depth: 0,
    overrideAccess: true,
    req,
  });

  if (membership.tryQueueVisitId !== visitId) {
    // A newer tab can replace this visit. Only the New markers need the
    // original baseline, so keep the queue readable without guessing it.
    return undefined;
  }

  return {
    membershipId: active.membershipId,
    unseenAfterSequence: membership.tryQueueUnseenAfterSequence ?? null,
  };
}

export async function allocateTryQueueDiscoverySequence(
  req: PayloadRequest,
): Promise<number> {
  const active = await requireActiveHouseholdMembership(req);

  while (true) {
    const household = await req.payload.findByID({
      collection: "households",
      id: active.householdId,
      depth: 0,
      overrideAccess: true,
      showHiddenFields: true,
      req,
    });
    const currentSequence = household.lastTryQueueDiscoverySequence ?? 0;
    const nextSequence = currentSequence + 1;
    const claimed = await req.payload.update({
      collection: "households",
      where: {
        and: [
          { id: { equals: active.householdId } },
          { lastTryQueueDiscoverySequence: { equals: currentSequence } },
        ],
      },
      data: { lastTryQueueDiscoverySequence: nextSequence },
      depth: 0,
      overrideAccess: true,
      req,
    });

    if (claimed.docs.length === 1) {
      return nextSequence;
    }
  }
}
