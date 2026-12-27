import type { CollectionConfig, Field } from "payload";

import {
  activeHouseholdRecordsOnly,
  assignActiveHousehold,
  operatorOnly,
} from "../access/household-access";
import {
  WINE_COUNTRIES,
  WINE_ESTIMATE_FIELDS,
  WINE_JUDGMENTS,
  WINE_STYLES,
} from "../wines/wine-model";

/**
 * The Wine collection of a Household (CONTEXT.md): Wines, Bottles, Wine
 * purchases, Shops, and Wine notes. Members read their own Household's
 * records. Every write goes through src/wines/wine-collection.ts, which
 * checks the Household and keeps the records consistent, so members have no
 * direct write access here.
 */
function householdCollection(
  slug: string,
  useAsTitle: string,
  fields: Field[],
): CollectionConfig {
  return {
    slug,
    graphQL: false,
    admin: { useAsTitle },
    access: {
      admin: operatorOnly,
      create: operatorOnly,
      read: activeHouseholdRecordsOnly,
      update: operatorOnly,
      delete: operatorOnly,
    },
    hooks: { beforeValidate: [assignActiveHousehold] },
    fields: [
      {
        name: "household",
        type: "relationship",
        relationTo: "households",
        required: true,
        index: true,
      },
      ...fields,
    ],
  };
}

const wine: Field = {
  name: "wine",
  type: "relationship",
  relationTo: "wines",
  required: true,
  index: true,
};
/** Unset when the vintage is unknown, or the Wine has none. */
const vintage: Field = { name: "vintage", type: "number" };

export const Wines = householdCollection("wines", "producer", [
  { name: "producer", type: "text", required: true },
  { name: "name", type: "text" },
  {
    name: "identityKey",
    type: "text",
    required: true,
    unique: true,
    admin: { readOnly: true, description: "Household + producer + name; one Wine per identity." },
  },
  { name: "style", type: "select", options: [...WINE_STYLES] },
  {
    name: "grapes",
    type: "array",
    fields: [
      { name: "name", type: "text", required: true },
      { name: "share", type: "number", min: 0, max: 100 },
      { name: "grape", type: "relationship", relationTo: "grapes" },
    ],
  },
  { name: "region", type: "text" },
  { name: "country", type: "select", options: [...WINE_COUNTRIES] },
  { name: "appellation", type: "text" },
  {
    name: "judgment",
    type: "select",
    required: true,
    defaultValue: "unrated",
    options: [...WINE_JUDGMENTS],
  },
  {
    name: "estimates",
    type: "select",
    hasMany: true,
    options: [...WINE_ESTIMATE_FIELDS],
    admin: { description: "Fields whose value Foodorio inferred or looked up." },
  },
  { name: "frontImage", type: "upload", relationTo: "media" },
  { name: "backImage", type: "upload", relationTo: "media" },
]);

export const WineShops = householdCollection("wine-shops", "name", [
  { name: "name", type: "text", required: true },
  { name: "nameKey", type: "text", required: true, unique: true, admin: { readOnly: true } },
  { name: "url", type: "text" },
]);

export const WinePurchases = householdCollection("wine-purchases", "id", [
  wine,
  { name: "count", type: "number", required: true, min: 1 },
  vintage,
  { name: "shop", type: "relationship", relationTo: "wine-shops", index: true },
  {
    name: "pricePerBottle",
    type: "number",
    min: 0,
    admin: { description: "In euros. Unset for a gift or an unknown price." },
  },
  { name: "purchasedOn", type: "date" },
]);

export const WineBottles = householdCollection("wine-bottles", "id", [
  wine,
  vintage,
  {
    // Unset once the Wine purchase of a taken-out Bottle was deleted.
    name: "purchase",
    type: "relationship",
    relationTo: "wine-purchases",
    index: true,
  },
  {
    // Unset while the Bottle is in the Cellar.
    name: "takenOutOn",
    type: "date",
    index: true,
  },
]);

export const WineNotes = householdCollection("wine-notes", "text", [
  wine,
  {
    name: "membership",
    type: "relationship",
    relationTo: "household-memberships",
    required: true,
    index: true,
  },
  { name: "text", type: "textarea" },
  vintage,
  { name: "notedOn", type: "date" },
  { name: "place", type: "text" },
]);
