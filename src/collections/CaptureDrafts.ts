import type { CollectionConfig } from "payload";

import {
  activeHouseholdMember,
  activeHouseholdRecordsOnly,
  assignActiveHousehold,
  operatorOnly,
  operatorOnlyField,
} from "../access/household-access";
import { recipeContentFields } from "./fields/recipe-content-fields";

/**
 * A Capture draft: a temporary, Household-visible record of an active
 * Capture. It never appears in the Recipe library; confirming it creates
 * the Source snapshot and creates or enriches the Recipe, then deletes it.
 * Product writes go through src/capture/capture-drafts.ts.
 */
export const CaptureDrafts: CollectionConfig = {
  slug: "capture-drafts",
  graphQL: {
    singularName: "CaptureDraft",
    pluralName: "CaptureDrafts",
    disableMutations: true,
  },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "status", "sourceUrl", "updatedAt"],
  },
  access: {
    admin: operatorOnly,
    create: activeHouseholdMember,
    read: activeHouseholdRecordsOnly,
    update: activeHouseholdRecordsOnly,
    delete: activeHouseholdRecordsOnly,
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
      access: { update: operatorOnlyField },
    },
    {
      // Set when the draft enriches an existing (link-only) Recipe.
      name: "recipe",
      type: "relationship",
      relationTo: "recipes",
      access: { update: operatorOnlyField },
    },
    {
      name: "createdBy",
      type: "relationship",
      relationTo: "household-memberships",
      required: true,
      access: { update: operatorOnlyField },
    },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "processing",
      index: true,
      options: [
        { label: "Processing", value: "processing" },
        { label: "Ready for review", value: "ready" },
        { label: "Failed", value: "failed" },
      ],
    },
    {
      name: "sourceUrl",
      type: "text",
      admin: { description: "Submitted Source URL; empty for photo Captures." },
    },
    {
      name: "normalizedUrl",
      type: "text",
      index: true,
    },
    {
      name: "identityKey",
      type: "text",
      unique: true,
      hidden: true,
      admin: { description: "Household + normalized URL; one draft per Source." },
    },
    {
      name: "attempt",
      type: "number",
      required: true,
      defaultValue: 1,
      admin: { description: "Extraction attempt; stale jobs skip themselves." },
    },
    {
      name: "extractionMethod",
      type: "text",
    },
    {
      name: "warnings",
      type: "text",
      hasMany: true,
    },
    {
      name: "errorMessage",
      type: "text",
    },
    {
      name: "extracted",
      type: "json",
      hidden: true,
      admin: {
        description:
          "Unedited extraction result; becomes the immutable Source snapshot.",
      },
    },
    { name: "title", type: "text" },
    ...recipeContentFields,
  ],
};
