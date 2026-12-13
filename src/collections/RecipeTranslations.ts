import type { CollectionConfig } from "payload";

import {
  activeHouseholdRecordsOnly,
  operatorOnly,
} from "../access/household-access";
import { APP_LANGUAGES } from "../recipes/languages";

const translatedRow = [
  { name: "heading", type: "text" as const },
  { name: "text", type: "textarea" as const, required: true },
];

/**
 * A stored translation of one Recipe into one app language (issue #67).
 * The Recipe keeps its original text; this is a derived copy that any
 * Household member can make again. Rows align by position with the
 * Recipe's ingredient and step rows. `sourceHash` is the hash of the
 * original text the translation was made from: when it differs from the
 * Recipe's current text, the translation is stale.
 *
 * Members read it; only src/recipes/recipe-translation.ts writes it.
 */
export const RecipeTranslations: CollectionConfig = {
  slug: "recipe-translations",
  graphQL: {
    singularName: "RecipeTranslation",
    pluralName: "RecipeTranslations",
    disableMutations: true,
    disableQueries: true,
  },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "language", "recipe", "translatedAt"],
  },
  access: {
    admin: operatorOnly,
    create: operatorOnly,
    read: activeHouseholdRecordsOnly,
    update: operatorOnly,
    delete: operatorOnly,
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
      name: "recipe",
      type: "relationship",
      relationTo: "recipes",
      required: true,
      index: true,
    },
    {
      name: "language",
      type: "select",
      required: true,
      options: [...APP_LANGUAGES],
    },
    {
      // Recipe id + language: one translation per Recipe and language.
      name: "key",
      type: "text",
      required: true,
      unique: true,
      admin: { readOnly: true },
    },
    {
      name: "sourceLanguage",
      type: "text",
      admin: { description: "The language translated from (ISO 639-1)." },
    },
    { name: "title", type: "text", required: true },
    { name: "description", type: "textarea" },
    { name: "notes", type: "textarea" },
    {
      name: "ingredients",
      type: "array",
      fields: [
        ...translatedRow,
        { name: "name", type: "text" },
        { name: "qualifiers", type: "text" },
        {
          // The number guard kept the original line (a number or unit
          // of the original was missing in the translated line).
          name: "keptOriginal",
          type: "checkbox",
          defaultValue: false,
        },
      ],
    },
    {
      name: "steps",
      type: "array",
      fields: [
        ...translatedRow,
        { name: "keptOriginal", type: "checkbox", defaultValue: false },
      ],
    },
    { name: "sourceHash", type: "text", required: true },
    { name: "model", type: "text" },
    { name: "translatedAt", type: "date", required: true },
  ],
};
