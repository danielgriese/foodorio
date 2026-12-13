import type { CollectionBeforeValidateHook, CollectionConfig } from "payload";

import {
  activeHouseholdMember,
  operatorOnly,
  relationshipId,
} from "../access/household-access";
import { payloadRequestLanguage } from "../i18n/member-language";
import { INGREDIENT_CATEGORIES } from "../ingredients/catalog-data";

const prepareIngredient: CollectionBeforeValidateHook = ({
  data,
  originalDoc,
}) => {
  if (!data) {
    return data;
  }

  if (!data.key && !originalDoc?.key && typeof data.labelEn === "string") {
    data.key = data.labelEn
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  if (
    data.mergedInto &&
    originalDoc?.id !== undefined &&
    String(relationshipId(data.mergedInto)) === String(originalDoc.id)
  ) {
    throw new Error("An Ingredient cannot be merged into itself.");
  }

  return data;
};

/**
 * The shared Ingredient catalog. Not Household-owned: operators maintain it
 * (Payload admin or `npm run ingredients:sync`); Household members can only
 * read it. Household activity never changes it.
 */
export const Ingredients: CollectionConfig = {
  slug: "ingredients",
  graphQL: {
    disableMutations: true,
  },
  admin: {
    useAsTitle: "labelEn",
    defaultColumns: ["labelEn", "labelDe", "category", "key"],
    listSearchableFields: ["labelEn", "labelDe", "key"],
  },
  access: {
    admin: operatorOnly,
    create: operatorOnly,
    read: activeHouseholdMember,
    update: operatorOnly,
    delete: operatorOnly,
  },
  hooks: {
    beforeValidate: [prepareIngredient],
  },
  fields: [
    {
      name: "key",
      type: "text",
      required: true,
      unique: true,
      index: true,
      admin: {
        description:
          "Stable catalog key used by the sync command. Never change it after creation.",
      },
    },
    { name: "labelDe", type: "text", required: true },
    { name: "labelEn", type: "text", required: true },
    {
      name: "label",
      type: "text",
      virtual: true,
      admin: { hidden: true },
      hooks: {
        // The label in the interface language of the request (docs/i18n.md).
        afterRead: [
          async ({ req, siblingData }) =>
            (await payloadRequestLanguage(req)) === "de"
              ? (siblingData.labelDe ?? siblingData.labelEn)
              : siblingData.labelEn,
        ],
      },
    },
    {
      name: "category",
      type: "select",
      required: true,
      index: true,
      options: [...INGREDIENT_CATEGORIES],
    },
    {
      name: "aliases",
      type: "array",
      admin: {
        description:
          "Approved Ingredient aliases (singular, plural and common spellings). Only these map Recipe ingredients automatically.",
      },
      fields: [
        {
          name: "language",
          type: "select",
          required: true,
          options: ["de", "en"],
        },
        { name: "text", type: "text", required: true },
      ],
    },
    {
      name: "externalReferences",
      type: "array",
      admin: {
        description:
          "Optional cross-references to external catalogs, kept as provenance only. They never define identity.",
      },
      fields: [
        { name: "system", type: "text", required: true },
        { name: "identifier", type: "text", required: true },
        { name: "url", type: "text" },
        { name: "license", type: "text" },
        { name: "retrievedAt", type: "date" },
        { name: "note", type: "text" },
      ],
    },
    {
      name: "mergedInto",
      type: "relationship",
      relationTo: "ingredients",
      admin: {
        description:
          "Set when this Ingredient was merged into another one. Recipe ingredients then resolve to the target.",
      },
    },
  ],
};
