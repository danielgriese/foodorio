import type { CollectionBeforeValidateHook, CollectionConfig } from "payload";

import {
  activeHouseholdRecordsOnly,
  activeHouseholdMember,
  isPayloadOperator,
  operatorOnly,
  operatorOnlyField,
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";
import { mapIngredientsOnWrite } from "../ingredients/recipe-ingredient-mapping";
import { allocateTryQueueDiscoverySequence } from "../recipes/try-queue-visits";
import { recipeContentFields } from "./fields/recipe-content-fields";

const prepareRecipe: CollectionBeforeValidateHook = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (!data) {
    return data;
  }

  const changesLifecycle =
    operation === "update" &&
    ((data.judgment !== undefined &&
      data.judgment !== originalDoc?.judgment) ||
      (data.inTryQueue !== undefined &&
        data.inTryQueue !== originalDoc?.inTryQueue));
  const changesCookingUndo =
    operation === "update" &&
    data.pendingCookingUndoTokenHash !== undefined &&
    data.pendingCookingUndoTokenHash !==
      originalDoc?.pendingCookingUndoTokenHash;

  if (changesLifecycle && req.context.allowRecipeLifecycleMutation !== true) {
    throw new Error(
      "Recipe lifecycle changes must use the Recipe-library operation.",
    );
  }

  if (changesCookingUndo && req.context.allowCookingUndoMutation !== true) {
    throw new Error(
      "Cooking Undo changes must use the Recipe-library operation.",
    );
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
    throw new Error("A Recipe cannot belong to another Household.");
  }

  const householdId = active?.householdId ?? requestedHousehold;

  if (!householdId) {
    throw new Error("A Recipe requires a Household.");
  }

  const sourceId = data.source
    ? relationshipId(data.source)
    : originalDoc?.source
      ? relationshipId(originalDoc.source)
      : undefined;

  if (!sourceId) {
    throw new Error("A Recipe requires a Source.");
  }

  const source = await req.payload.findByID({
    collection: "sources",
    id: sourceId,
    depth: 0,
    overrideAccess: !active,
    req,
  });

  if (relationshipId(source.household) !== householdId) {
    throw new Error("A Recipe and its Source must belong to the same Household.");
  }

  const requestedMembership = data.addedBy
    ? relationshipId(data.addedBy)
    : undefined;
  const originalMembership = originalDoc?.addedBy
    ? relationshipId(originalDoc.addedBy)
    : undefined;
  const membershipId = requestedMembership ?? originalMembership;

  if (!membershipId) {
    throw new Error("A Recipe requires an adding Household member.");
  }

  const membership = await req.payload.findByID({
    collection: "household-memberships",
    id: membershipId,
    depth: 0,
    overrideAccess: !active,
    req,
  });

  if (relationshipId(membership.household) !== householdId) {
    throw new Error(
      "A Recipe and its adding member must belong to the same Household.",
    );
  }

  if (
    active &&
    ((operation === "create" &&
      requestedMembership !== active.membershipId) ||
      (operation === "update" &&
      requestedMembership !== undefined &&
      requestedMembership !== originalMembership))
  ) {
    throw new Error("A Recipe cannot be attributed to another Household member.");
  }

  if (operation === "create" && active) {
    data.household = active.householdId;
    data.addedBy = active.membershipId;
    data.tryQueueDiscoverySequence = await allocateTryQueueDiscoverySequence(req);
  } else if (
    data.tryQueueDiscoverySequence !== undefined &&
    data.tryQueueDiscoverySequence !== originalDoc?.tryQueueDiscoverySequence
  ) {
    throw new Error("A Recipe's Try queue discovery sequence cannot change.");
  }

  return data;
};

export const Recipes: CollectionConfig = {
  slug: "recipes",
  graphQL: {
    disableMutations: true,
  },
  admin: {
    useAsTitle: "title",
  },
  access: {
    admin: operatorOnly,
    create: activeHouseholdMember,
    read: activeHouseholdRecordsOnly,
    update: activeHouseholdRecordsOnly,
    delete: activeHouseholdRecordsOnly,
  },
  hooks: {
    beforeValidate: [prepareRecipe],
    beforeChange: [mapIngredientsOnWrite],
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
      name: "source",
      type: "relationship",
      relationTo: "sources",
      required: true,
      unique: true,
      index: true,
      access: {
        update: operatorOnlyField,
      },
    },
    {
      name: "title",
      type: "text",
      required: true,
    },
    {
      name: "linkOnly",
      type: "checkbox",
      defaultValue: true,
      index: true,
      admin: {
        description:
          "A POC link-only stub without parsed content. Parsing the Source enriches it in place.",
      },
    },
    ...recipeContentFields,
    {
      name: "titleLookupStatus",
      type: "select",
      required: true,
      defaultValue: "pending",
      options: ["pending", "succeeded", "failed"],
    },
    {
      name: "inTryQueue",
      type: "checkbox",
      required: true,
      defaultValue: true,
      index: true,
    },
    {
      name: "judgment",
      type: "select",
      required: true,
      defaultValue: "neutral",
      index: true,
      options: ["favorite", "neutral", "discarded"],
    },
    {
      name: "addedBy",
      type: "relationship",
      relationTo: "household-memberships",
      required: true,
      hidden: true,
      access: {
        update: operatorOnlyField,
      },
    },
    {
      name: "tryQueueDiscoverySequence",
      type: "number",
      hidden: true,
    },
    {
      name: "pendingCookingUndoTokenHash",
      type: "text",
      hidden: true,
      access: {
        read: ({ req }) =>
          isPayloadOperator(req) ||
          req.context.allowCookingUndoMutation === true,
      },
    },
    {
      name: "unseen",
      type: "checkbox",
      virtual: true,
      admin: {
        hidden: true,
      },
    },
    {
      // Filled by the Recipe-library operations from the Recipe's Cookings.
      name: "lastCookedOn",
      type: "date",
      virtual: true,
      admin: {
        hidden: true,
      },
    },
    {
      // Filled by the Recipe-library operations from the Cook-soon votes:
      // the display names of the members who voted, earliest vote first.
      name: "cookSoonVoters",
      type: "text",
      hasMany: true,
      virtual: true,
      admin: {
        hidden: true,
      },
    },
    {
      // The next date the Recipe is planned for and not cooked yet.
      name: "plannedOn",
      type: "date",
      virtual: true,
      admin: {
        hidden: true,
      },
    },
    {
      name: "cookSoonVotedByMe",
      type: "checkbox",
      virtual: true,
      admin: {
        hidden: true,
      },
    },
    {
      name: "cookingCount",
      type: "number",
      virtual: true,
      admin: {
        hidden: true,
      },
    },
  ],
};
