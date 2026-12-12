import type { CollectionConfig } from "payload";

import {
  activeHouseholdMember,
  activeHouseholdRecordsOnly,
  assignActiveHousehold,
  operatorOnly,
  operatorOnlyField,
} from "../access/household-access";

/**
 * Creator website memory: where a creator publishes full recipes, per
 * creator handle and Household. Later Captures from the same creator
 * search there directly and skip the Instagram profile read. Written by
 * src/capture/creator-websites.ts.
 */
export const CreatorWebsites: CollectionConfig = {
  slug: "creator-websites",
  graphQL: false,
  admin: {
    useAsTitle: "handle",
    defaultColumns: ["handle", "websiteUrl", "learnedFrom", "updatedAt"],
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
      name: "platform",
      type: "select",
      required: true,
      defaultValue: "instagram",
      options: [{ label: "Instagram", value: "instagram" }],
    },
    {
      // Lower case, without "@".
      name: "handle",
      type: "text",
      required: true,
    },
    {
      // The site's home page, archive page, or a recipe page.
      name: "websiteUrl",
      type: "text",
      required: true,
    },
    {
      name: "learnedFrom",
      type: "select",
      required: true,
      defaultValue: "search",
      options: [
        { label: "Found by the search", value: "search" },
        { label: "Entered by a Household member", value: "member" },
      ],
    },
    {
      name: "identityKey",
      type: "text",
      required: true,
      unique: true,
      hidden: true,
      admin: { description: "Household + platform + handle." },
    },
  ],
};
