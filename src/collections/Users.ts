import type { CollectionConfig } from "payload";

import { operatorOnly } from "../access/household-access";

export const Users: CollectionConfig = {
  slug: "users",
  admin: {
    useAsTitle: "email",
  },
  auth: true,
  access: {
    admin: operatorOnly,
    create: operatorOnly,
    read: operatorOnly,
    update: operatorOnly,
    delete: operatorOnly,
  },
  fields: [],
};
