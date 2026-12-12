import type { CollectionBeforeValidateHook, CollectionConfig } from "payload";

import {
  activeHouseholdMember,
  activeHouseholdRecordsOnly,
  isPayloadOperator,
  operatorOnly,
  operatorOnlyField,
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";

const prepareCookSoonVote: CollectionBeforeValidateHook = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (!data) {
    return data;
  }

  const active =
    req.user && !isPayloadOperator(req)
      ? await requireActiveHouseholdMembership(req)
      : undefined;
  const requestedHousehold = data.household
    ? relationshipId(data.household)
    : originalDoc?.household
      ? relationshipId(originalDoc.household)
      : undefined;

  if (
    active &&
    requestedHousehold !== undefined &&
    requestedHousehold !== active.householdId
  ) {
    throw new Error("A Cook-soon vote cannot belong to another Household.");
  }

  const householdId = active?.householdId ?? requestedHousehold;

  if (!householdId) {
    throw new Error("A Cook-soon vote requires a Household.");
  }

  if (operation !== "create") {
    return data;
  }

  if (!data.recipe) {
    throw new Error("A Cook-soon vote requires a Recipe.");
  }

  const recipe = await req.payload.findByID({
    collection: "recipes",
    id: relationshipId(data.recipe),
    depth: 0,
    overrideAccess: !req.user,
    req,
  });

  if (relationshipId(recipe.household) !== householdId) {
    throw new Error(
      "A Cook-soon vote and its Recipe must belong to the same Household.",
    );
  }

  if (recipe.judgment === "discarded") {
    throw new Error("A Discarded Recipe cannot get a Cook-soon vote.");
  }

  if (active) {
    // A member only ever votes for themself.
    data.household = active.householdId;
    data.membership = active.membershipId;
    return data;
  }

  if (!data.membership) {
    throw new Error("A Cook-soon vote requires a Household member.");
  }

  const membership = await req.payload.findByID({
    collection: "household-memberships",
    id: relationshipId(data.membership),
    depth: 0,
    overrideAccess: true,
    req,
  });

  if (relationshipId(membership.household) !== householdId) {
    throw new Error(
      "A Cook-soon vote and its member must belong to the same Household.",
    );
  }

  return data;
};

/**
 * One Household member's wish to cook a Recipe soon. Product code goes
 * through src/recipes/cook-soon-votes.ts; the votes reach the client as
 * fields of the Recipe, so the collection has no GraphQL surface.
 */
export const CookSoonVotes: CollectionConfig = {
  slug: "cook-soon-votes",
  graphQL: false,
  access: {
    admin: operatorOnly,
    create: activeHouseholdMember,
    read: activeHouseholdRecordsOnly,
    update: activeHouseholdRecordsOnly,
    delete: activeHouseholdRecordsOnly,
  },
  hooks: {
    beforeValidate: [prepareCookSoonVote],
  },
  fields: [
    {
      name: "household",
      type: "relationship",
      relationTo: "households",
      required: true,
      index: true,
      access: { update: operatorOnlyField },
    },
    {
      name: "recipe",
      type: "relationship",
      relationTo: "recipes",
      required: true,
      index: true,
      access: { update: operatorOnlyField },
    },
    {
      name: "membership",
      type: "relationship",
      relationTo: "household-memberships",
      required: true,
      index: true,
      access: { update: operatorOnlyField },
    },
    {
      // Set while a Cooking has ended the vote. Undoing that Cooking
      // clears it, which brings the vote back.
      name: "endedByCooking",
      type: "relationship",
      relationTo: "cookings",
      index: true,
    },
  ],
};
