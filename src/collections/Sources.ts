import type {
  CollectionBeforeDeleteHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
} from "payload";

import {
  activeHouseholdRecordsOnly,
  activeHouseholdMember,
  isPayloadOperator,
  operatorOnly,
  operatorOnlyField,
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";
import { normalizeSourceUrl } from "../sources/source-url";

const prepareSource: CollectionBeforeValidateHook = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (!data) {
    return data;
  }

  let householdId = data.household
    ? relationshipId(data.household)
    : originalDoc?.household
      ? relationshipId(originalDoc.household)
      : undefined;

  if (req.user && !isPayloadOperator(req)) {
    const active = await requireActiveHouseholdMembership(req);

    if (householdId !== undefined && householdId !== active.householdId) {
      throw new Error("A Source cannot belong to another Household.");
    }

    householdId = active.householdId;
    if (operation === "create") {
      data.household = householdId;
    }
  }

  if (!householdId) {
    throw new Error("A Source requires a Household.");
  }

  if (operation === "create") {
    const originalUrl = String(data.url ?? "").trim();
    const normalizedUrl = normalizeSourceUrl(originalUrl);

    data.url = originalUrl;
    data.normalizedUrl = normalizedUrl;
    data.identityKey = `${householdId}:${normalizedUrl}`;
  }

  return data;
};

const preventDeletingUsedSource: CollectionBeforeDeleteHook = async ({
  id,
  req,
}) => {
  const recipes = await req.payload.find({
    collection: "recipes",
    where: { source: { equals: id } },
    limit: 1,
    depth: 0,
    overrideAccess: !req.user || isPayloadOperator(req),
    req,
  });

  if (recipes.totalDocs > 0) {
    throw new Error("A Source in use by a Recipe cannot be deleted.");
  }
};

export const Sources: CollectionConfig = {
  slug: "sources",
  graphQL: {
    disableMutations: true,
  },
  admin: {
    useAsTitle: "url",
  },
  access: {
    admin: operatorOnly,
    create: activeHouseholdMember,
    read: activeHouseholdRecordsOnly,
    update: activeHouseholdRecordsOnly,
    delete: activeHouseholdRecordsOnly,
  },
  hooks: {
    beforeValidate: [prepareSource],
    beforeDelete: [preventDeletingUsedSource],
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
      name: "url",
      type: "text",
      required: true,
      access: {
        update: operatorOnlyField,
      },
    },
    {
      name: "normalizedUrl",
      type: "text",
      required: true,
      index: true,
      access: {
        create: operatorOnlyField,
        update: operatorOnlyField,
      },
    },
    {
      name: "identityKey",
      type: "text",
      required: true,
      unique: true,
      index: true,
      hidden: true,
      access: {
        create: operatorOnlyField,
        read: operatorOnlyField,
        update: operatorOnlyField,
      },
    },
  ],
};
