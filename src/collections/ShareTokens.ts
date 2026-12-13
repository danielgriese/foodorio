import type { CollectionConfig } from "payload";

import { operatorOnly } from "../access/household-access";

const denied = () => false;

/**
 * Share tokens: one personal token per Household member for the iPhone
 * "Save to Foodorio" Shortcut (POST /api/captures/share). Foodorio stores
 * only the SHA-256 hash of a token; the token itself is shown once.
 *
 * Members never read or write this collection through the API. The member
 * operations in src/capture/share-tokens.ts derive the member from the
 * session and use the Local API.
 */
export const ShareTokens: CollectionConfig = {
  slug: "share-tokens",
  graphQL: false,
  admin: {
    defaultColumns: ["membership", "createdAt", "lastUsedAt"],
  },
  access: {
    admin: operatorOnly,
    create: denied,
    read: operatorOnly,
    update: denied,
    delete: operatorOnly,
  },
  fields: [
    {
      // One active token per member: a new token replaces the old row.
      name: "membership",
      type: "relationship",
      relationTo: "household-memberships",
      required: true,
      unique: true,
      index: true,
    },
    {
      // SHA-256 (hex) of the token. The token has 256 random bits, so a
      // fast hash is enough; lookup by hash avoids comparing secrets in code.
      name: "tokenHash",
      type: "text",
      required: true,
      unique: true,
      index: true,
      hidden: true,
    },
    {
      name: "lastUsedAt",
      type: "date",
    },
  ],
};
