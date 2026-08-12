import type { CollectionConfig } from "payload";

import {
  activeHouseholdRecordsOnly,
  operatorOnly,
  operatorOnlyField,
} from "../access/household-access";

export const HouseholdMemberships: CollectionConfig = {
  slug: "household-memberships",
  admin: {
    useAsTitle: "displayName",
  },
  access: {
    admin: operatorOnly,
    create: operatorOnly,
    read: activeHouseholdRecordsOnly,
    update: operatorOnly,
    delete: operatorOnly,
  },
  fields: [
    {
      name: "provisioningKey",
      type: "text",
      required: true,
      unique: true,
      index: true,
      access: {
        read: operatorOnlyField,
        update: operatorOnlyField,
      },
    },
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
      name: "displayName",
      type: "text",
      required: true,
    },
    {
      name: "endedAt",
      type: "date",
      index: true,
    },
    {
      name: "tryQueueVisitId",
      type: "text",
      access: {
        read: operatorOnlyField,
        update: operatorOnlyField,
      },
    },
    {
      name: "tryQueueUnseenAfterSequence",
      type: "number",
      access: {
        read: operatorOnlyField,
        update: operatorOnlyField,
      },
    },
    {
      name: "tryQueueSeenThroughSequence",
      type: "number",
      access: {
        read: operatorOnlyField,
        update: operatorOnlyField,
      },
    },
  ],
};
