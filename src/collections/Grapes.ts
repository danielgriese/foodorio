import type { CollectionConfig } from "payload";

import { activeHouseholdMember, operatorOnly } from "../access/household-access";
import { GRAPE_ALIAS_LANGUAGES, GRAPE_COLOURS } from "../wines/grape-data";

/**
 * The shared Grape catalog. Not Household-owned: operators maintain it
 * (Payload admin or `npm run grapes:sync`). Household activity never
 * changes it.
 */
export const Grapes: CollectionConfig = {
  slug: "grapes",
  graphQL: false,
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "colour", "vivc", "key"],
    listSearchableFields: ["name", "key"],
  },
  access: {
    admin: operatorOnly,
    create: operatorOnly,
    read: activeHouseholdMember,
    update: operatorOnly,
    delete: operatorOnly,
  },
  fields: [
    {
      name: "key",
      type: "text",
      required: true,
      unique: true,
      index: true,
      admin: {
        description: "Stable catalog key used by the sync command. Never change it after creation.",
      },
    },
    { name: "name", type: "text", required: true },
    { name: "colour", type: "select", required: true, options: [...GRAPE_COLOURS] },
    {
      name: "vivc",
      type: "text",
      admin: { description: "Number in the Vitis International Variety Catalogue; a cross-reference." },
    },
    {
      name: "aliases",
      type: "array",
      admin: { description: "Approved Grape aliases. Only these map a Wine grape without a model pick." },
      fields: [
        { name: "language", type: "select", required: true, options: [...GRAPE_ALIAS_LANGUAGES] },
        { name: "text", type: "text", required: true },
      ],
    },
  ],
};
