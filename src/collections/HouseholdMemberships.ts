import type { CollectionConfig } from "payload";

import {
  activeHouseholdMembershipsOnly,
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
    read: activeHouseholdMembershipsOnly,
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
  ],
};
