import type { CollectionConfig } from "payload";

import { operatorOrCurrentProductAccess } from "../access/household-access";

const denied = () => false;

export const ProductAccesses: CollectionConfig = {
  slug: "product-accesses",
  admin: {
    hidden: true,
  },
  auth: {
    loginWithUsername: {
      allowEmailLogin: false,
      requireEmail: false,
      requireUsername: true,
    },
    removeTokenFromResponses: true,
    tokenExpiration: 60 * 60 * 24 * 30,
  },
  access: {
    create: denied,
    read: operatorOrCurrentProductAccess,
    update: denied,
    delete: denied,
    admin: denied,
  },
  fields: [
    {
      name: "provisioningKey",
      type: "text",
      required: true,
      unique: true,
      index: true,
    },
    {
      name: "accessKey",
      type: "text",
      required: true,
      unique: true,
      index: true,
      hidden: true,
    },
    {
      // Where the access key comes from. "env": derived from
      // HOUSEHOLD_ACCESS_SECRET (or a TRIAL_* key) by provisioning, which may
      // rotate it; an empty value means "env". "app": random, created on the
      // Household screen; provisioning never changes it.
      name: "accessKeySource",
      type: "select",
      defaultValue: "env",
      options: [
        { label: "Environment (provisioning)", value: "env" },
        { label: "App (Household screen)", value: "app" },
      ],
    },
    {
      name: "membership",
      type: "relationship",
      relationTo: "household-memberships",
      required: true,
    },
  ],
};
