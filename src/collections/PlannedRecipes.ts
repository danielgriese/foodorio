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

const preparePlannedRecipe: CollectionBeforeValidateHook = async ({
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
    throw new Error("A Planned Recipe cannot belong to another Household.");
  }

  const householdId = active?.householdId ?? requestedHousehold;

  if (!householdId) {
    throw new Error("A Planned Recipe requires a Household.");
  }

  if (operation === "create") {
    if (!data.recipe) {
      throw new Error("A Planned Recipe requires a Recipe.");
    }

    const recipe = await req.payload.findByID({
      collection: "recipes",
      id: relationshipId(data.recipe),
      depth: 0,
      overrideAccess: !req.user,
      req,
    });

    if (relationshipId(recipe.household) !== householdId) {
      throw new Error(
        "A Planned Recipe and its Recipe must belong to the same Household.",
      );
    }

    if (recipe.judgment === "discarded") {
      throw new Error("A Discarded Recipe cannot be planned.");
    }

    if (active) {
      data.household = active.householdId;
    }
  }

  if (data.cooking) {
    const cooking = await req.payload.findByID({
      collection: "cookings",
      id: relationshipId(data.cooking),
      depth: 0,
      overrideAccess: !req.user,
      req,
    });
    const recipeId = relationshipId(data.recipe ?? originalDoc?.recipe);

    if (
      relationshipId(cooking.household) !== householdId ||
      relationshipId(cooking.recipe) !== recipeId
    ) {
      throw new Error("A Planned Recipe's Cooking must be of the same Recipe.");
    }
  }

  return data;
};

/**
 * A Recipe placed on a calendar date of the Household's Meal plan. Product
 * code changes the plan through src/recipes/meal-plan.ts; the client reads
 * it with the collection's own GraphQL query.
 */
export const PlannedRecipes: CollectionConfig = {
  slug: "planned-recipes",
  graphQL: {
    disableMutations: true,
  },
  access: {
    admin: operatorOnly,
    create: activeHouseholdMember,
    read: activeHouseholdRecordsOnly,
    update: activeHouseholdRecordsOnly,
    delete: activeHouseholdRecordsOnly,
  },
  hooks: {
    beforeValidate: [preparePlannedRecipe],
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
      name: "recipe",
      type: "relationship",
      relationTo: "recipes",
      required: true,
      index: true,
      access: { update: operatorOnlyField },
    },
    {
      // The calendar date, stored at midnight UTC like a Cooking's date.
      name: "plannedOn",
      type: "date",
      required: true,
      index: true,
      admin: { date: { pickerAppearance: "dayOnly" } },
    },
    {
      // Set when the Household confirmed it cooked this Planned Recipe.
      name: "cooking",
      type: "relationship",
      relationTo: "cookings",
      index: true,
    },
  ],
};
