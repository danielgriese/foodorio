import type { Access, PayloadRequest, Where } from "payload";

export type ActiveHouseholdMembership = {
  householdId: number | string;
  membershipId: number | string;
};

export function relationshipId(
  relationship: { id: number | string } | number | string,
): number | string {
  return typeof relationship === "object" ? relationship.id : relationship;
}

export function isPayloadOperator(req: PayloadRequest): boolean {
  return req.user?.collection === "users";
}

export const operatorOnly = ({ req }: { req: PayloadRequest }): boolean =>
  isPayloadOperator(req);

export const operatorOnlyField = operatorOnly;

export const operatorOrCurrentProductAccess: Access = ({ req }) => {
  if (isPayloadOperator(req)) {
    return true;
  }

  return req.user?.collection === "product-accesses"
    ? { id: { equals: req.user.id } }
    : false;
};

export async function resolveActiveHouseholdMembership(
  req: PayloadRequest,
): Promise<ActiveHouseholdMembership | null> {
  if (req.user?.collection !== "product-accesses") {
    return null;
  }

  const access = await req.payload.findByID({
    collection: "product-accesses",
    id: req.user.id,
    depth: 0,
    overrideAccess: true,
    req,
  });
  const membershipId = relationshipId(access.membership);
  const membership = await req.payload.findByID({
    collection: "household-memberships",
    id: membershipId,
    depth: 0,
    overrideAccess: true,
    req,
  });

  if (membership.endedAt) {
    return null;
  }

  return {
    householdId: relationshipId(membership.household),
    membershipId: membership.id,
  };
}

function operatorOrHouseholdScope(
  scope: (active: ActiveHouseholdMembership) => Where,
): Access {
  return async ({ req }) => {
    if (isPayloadOperator(req)) {
      return true;
    }

    const active = await resolveActiveHouseholdMembership(req);
    return active ? scope(active) : false;
  };
}

export const activeHouseholdOnly = operatorOrHouseholdScope(
  ({ householdId }) => ({ id: { equals: householdId } }),
);

export const activeHouseholdRecordsOnly = operatorOrHouseholdScope(
  ({ householdId }) => ({ household: { equals: householdId } }),
);

export const activeHouseholdMember: Access = async ({ req }) => {
  if (isPayloadOperator(req)) {
    return true;
  }

  return Boolean(await resolveActiveHouseholdMembership(req));
};

export async function requireActiveHouseholdMembership(
  req: PayloadRequest,
): Promise<ActiveHouseholdMembership> {
  const active = await resolveActiveHouseholdMembership(req);

  if (!active) {
    throw new Error("An active Household membership is required.");
  }

  return active;
}
