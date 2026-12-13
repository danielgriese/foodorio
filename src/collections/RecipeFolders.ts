import type { CollectionBeforeValidateHook, CollectionConfig } from "payload";

import {
  activeHouseholdMember,
  activeHouseholdRecordsOnly,
  assignActiveHousehold,
  operatorOnly,
  operatorOnlyField,
  relationshipId,
} from "../access/household-access";
import {
  normalizeRecipeFolderName,
  recipeFolderNameKey,
} from "../recipes/recipe-folder-rules";

/**
 * Normalizes the name and keeps it unique in the Household without regard
 * to case. Runs after `assignActiveHousehold`, so `household` is settled.
 */
const prepareRecipeFolder: CollectionBeforeValidateHook = async ({
  data,
  originalDoc,
  req,
}) => {
  if (!data) {
    return data;
  }

  const household = data.household ?? originalDoc?.household;
  const householdId = relationshipId(household);
  const name = normalizeRecipeFolderName(data.name ?? originalDoc?.name);
  const nameKey = recipeFolderNameKey(householdId, name);
  const sameName = await req.payload.find({
    collection: "recipe-folders",
    where: {
      and: [
        { nameKey: { equals: nameKey } },
        ...(originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : []),
      ],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    showHiddenFields: true,
    req,
  });

  if (sameName.docs[0]) {
    throw new Error(`A folder named "${sameName.docs[0].name}" exists already.`);
  }

  data.name = name;
  data.nameKey = nameKey;

  return data;
};

/**
 * A Recipe folder: a named grouping that a Household makes and fills by
 * hand (CONTEXT.md, ADR-0008). Recipes and Capture drafts list their
 * folders in a `folders` relation. The database removes a deleted folder
 * from those relations (the foreign key cascades); the Recipes stay.
 * Product code goes through src/recipes/recipe-folders.ts.
 */
export const RecipeFolders: CollectionConfig = {
  slug: "recipe-folders",
  graphQL: {
    singularName: "RecipeFolder",
    pluralName: "RecipeFolders",
    disableMutations: true,
    disableQueries: true,
  },
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "household", "updatedAt"],
  },
  access: {
    admin: operatorOnly,
    create: activeHouseholdMember,
    read: activeHouseholdRecordsOnly,
    update: activeHouseholdRecordsOnly,
    delete: activeHouseholdRecordsOnly,
  },
  hooks: {
    beforeValidate: [assignActiveHousehold, prepareRecipeFolder],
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
      name: "name",
      type: "text",
      required: true,
    },
    {
      name: "nameKey",
      type: "text",
      required: true,
      unique: true,
      hidden: true,
      admin: { description: "Household + name in lower case; one folder per name." },
    },
  ],
};
