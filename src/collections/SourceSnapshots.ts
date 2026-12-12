import type { CollectionConfig } from "payload";

import {
  activeHouseholdMember,
  activeHouseholdRecordsOnly,
  assignActiveHousehold,
  operatorOnly,
} from "../access/household-access";

/**
 * The immutable original recipe data extracted from a Source during a
 * confirmed Capture (ADR 0001). Members can read it; nobody but an operator
 * can change or delete it. One snapshot per Source.
 */
export const SourceSnapshots: CollectionConfig = {
  slug: "source-snapshots",
  graphQL: {
    singularName: "SourceSnapshot",
    pluralName: "SourceSnapshots",
    disableMutations: true,
  },
  admin: {
    useAsTitle: "title",
  },
  access: {
    admin: operatorOnly,
    create: activeHouseholdMember,
    read: activeHouseholdRecordsOnly,
    update: operatorOnly,
    delete: operatorOnly,
  },
  hooks: {
    beforeValidate: [assignActiveHousehold],
  },
  fields: [
    {
      name: "household",
      type: "relationship",
      relationTo: "households",
      required: true,
      index: true,
    },
    {
      name: "source",
      type: "relationship",
      relationTo: "sources",
      required: true,
      unique: true,
    },
    { name: "title", type: "text" },
    { name: "extractionMethod", type: "text" },
    { name: "content", type: "json", required: true },
    { name: "capturedAt", type: "date", required: true },
  ],
};
