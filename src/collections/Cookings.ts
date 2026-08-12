import type { CollectionBeforeValidateHook, CollectionConfig } from "payload";

import {
  activeHouseholdMember,
  activeHouseholdRecordsOnly,
  isPayloadOperator,
  operatorOnly,
  operatorOnlyField,
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";

const prepareCooking: CollectionBeforeValidateHook = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (!data) {
    return data;
  }

  const active =
    req.user && !isPayloadOperator(req)
      ? await requireActiveHouseholdMembership(req)
      : undefined;
  const requestedHousehold = data.household
    ? relationshipId(data.household)
    : originalDoc?.household
      ? relationshipId(originalDoc.household)
      : undefined;

  if (
    active &&
    requestedHousehold !== undefined &&
    requestedHousehold !== active.householdId
  ) {
    throw new Error("A Cooking cannot belong to another Household.");
  }

  const recipeId = data.recipe
    ? relationshipId(data.recipe)
    : originalDoc?.recipe
      ? relationshipId(originalDoc.recipe)
      : undefined;

  if (!recipeId) {
    throw new Error("A Cooking requires a Recipe.");
  }

  const recipe = await req.payload.findByID({
    collection: "recipes",
    id: recipeId,
    depth: 0,
    overrideAccess: !req.user,
    req,
  });

  const householdId = active?.householdId ?? requestedHousehold;

  if (!householdId) {
    throw new Error("A Cooking requires a Household.");
  }

  if (relationshipId(recipe.household) !== householdId) {
    throw new Error(
      "A Cooking and its Recipe must belong to the same Household.",
    );
  }

  if (operation === "create" && active) {
    data.household = active.householdId;
  }

  return data;
};

export const Cookings: CollectionConfig = {
  slug: "cookings",
  graphQL: {
    disableMutations: true,
  },
  admin: {
    useAsTitle: "cookedOn",
  },
  access: {
    admin: operatorOnly,
    create: activeHouseholdMember,
    read: activeHouseholdRecordsOnly,
    update: activeHouseholdRecordsOnly,
    delete: activeHouseholdRecordsOnly,
  },
  hooks: {
    beforeValidate: [prepareCooking],
  },
  fields: [
    {
      name: "household",
      type: "relationship",
      relationTo: "households",
      required: true,
      index: true,
      access: {
        update: operatorOnlyField,
      },
    },
    {
      name: "recipe",
      type: "relationship",
      relationTo: "recipes",
      required: true,
      index: true,
      access: {
        update: operatorOnlyField,
      },
    },
    {
      name: "cookedOn",
      type: "date",
      required: true,
      index: true,
      admin: {
        date: {
          pickerAppearance: "dayOnly",
        },
      },
      access: {
        update: operatorOnlyField,
      },
    },
  ],
};
