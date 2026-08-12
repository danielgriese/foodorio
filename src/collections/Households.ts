import type { CollectionConfig } from "payload";

import {
  activeHouseholdOnly,
  operatorOnly,
  operatorOnlyField,
} from "../access/household-access";

export const Households: CollectionConfig = {
  slug: "households",
  admin: {
    useAsTitle: "provisioningKey",
  },
  access: {
    admin: operatorOnly,
    create: operatorOnly,
    read: activeHouseholdOnly,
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
      name: "lastTryQueueDiscoverySequence",
      type: "number",
      defaultValue: 0,
      hidden: true,
    },
  ],
};
