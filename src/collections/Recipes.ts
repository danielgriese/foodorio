import type { CollectionBeforeValidateHook, CollectionConfig } from "payload";

import {
  activeHouseholdRecordsOnly,
  activeHouseholdMember,
  isPayloadOperator,
  operatorOnly,
  operatorOnlyField,
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";
import { allocateTryQueueDiscoverySequence } from "../recipes/try-queue-visits";

const prepareRecipe: CollectionBeforeValidateHook = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (!data || !req.user || isPayloadOperator(req)) {
    return data;
  }

  const active = await requireActiveHouseholdMembership(req);
  const requestedHousehold = data.household
    ? relationshipId(data.household)
    : originalDoc?.household
      ? relationshipId(originalDoc.household)
      : undefined;

  if (
    requestedHousehold !== undefined &&
    requestedHousehold !== active.householdId
  ) {
    throw new Error("A Recipe cannot belong to another Household.");
  }

  const sourceId = data.source
    ? relationshipId(data.source)
    : originalDoc?.source
      ? relationshipId(originalDoc.source)
      : undefined;

  if (!sourceId) {
    throw new Error("A Recipe requires a Source.");
  }

  await req.payload.findByID({
    collection: "sources",
    id: sourceId,
    depth: 0,
    overrideAccess: false,
    req,
  });

  const requestedMembership = data.addedBy
    ? relationshipId(data.addedBy)
    : undefined;
  const originalMembership = originalDoc?.addedBy
    ? relationshipId(originalDoc.addedBy)
    : undefined;

  if (
    (operation === "create" && requestedMembership !== active.membershipId) ||
    (operation === "update" &&
      requestedMembership !== undefined &&
      requestedMembership !== originalMembership)
  ) {
    throw new Error("A Recipe cannot be attributed to another Household member.");
  }

  if (operation === "create") {
    data.household = active.householdId;
    data.addedBy = active.membershipId;
    data.tryQueueDiscoverySequence = await allocateTryQueueDiscoverySequence(req);
  } else if (
    data.tryQueueDiscoverySequence !== undefined &&
    data.tryQueueDiscoverySequence !== originalDoc?.tryQueueDiscoverySequence
  ) {
    throw new Error("A Recipe's Try queue discovery sequence cannot change.");
  }

  return data;
};

export const Recipes: CollectionConfig = {
  slug: "recipes",
  graphQL: {
    disableMutations: true,
  },
  admin: {
    useAsTitle: "title",
  },
  access: {
    admin: operatorOnly,
    create: activeHouseholdMember,
    read: activeHouseholdRecordsOnly,
    update: activeHouseholdRecordsOnly,
    delete: activeHouseholdRecordsOnly,
  },
  hooks: {
    beforeValidate: [prepareRecipe],
  },
  fields: [
    {
      name: "household",
      type: "relationship",
      relationTo: "households",
      required: true,
      index: true,
      access: {
        update: operatorOnlyField,
      },
    },
    {
      name: "source",
      type: "relationship",
      relationTo: "sources",
      required: true,
      unique: true,
      index: true,
      access: {
        update: operatorOnlyField,
      },
    },
    {
      name: "title",
      type: "text",
      required: true,
    },
    {
      name: "titleLookupStatus",
      type: "select",
      required: true,
      defaultValue: "pending",
      options: ["pending", "succeeded", "failed"],
    },
    {
      name: "inTryQueue",
      type: "checkbox",
      required: true,
      defaultValue: true,
      index: true,
    },
    {
      name: "addedBy",
      type: "relationship",
      relationTo: "household-memberships",
      required: true,
      hidden: true,
      access: {
        update: operatorOnlyField,
      },
    },
    {
      name: "tryQueueDiscoverySequence",
      type: "number",
      hidden: true,
    },
    {
      name: "unseen",
      type: "checkbox",
      virtual: true,
      admin: {
        hidden: true,
      },
    },
  ],
};
