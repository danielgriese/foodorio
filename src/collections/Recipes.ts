import type {
  CollectionAfterDeleteHook,
  CollectionBeforeDeleteHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
  PayloadRequest,
} from "payload";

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
import { requireHouseholdFolders } from "../recipes/recipe-folder-rules";
import { translatedTitleOf } from "../recipes/recipe-translated-titles";
import { allocateTryQueueDiscoverySequence } from "../recipes/try-queue-visits";
import { recipeContentFields } from "./fields/recipe-content-fields";

/**
 * A Source identifies at most one Recipe, whether it is the Recipe's Source
 * or one of its Discovery Sources (`alsoSeenOn`). Payload's `unique` does
 * not reach across hasMany rows, so this hook checks it.
 */
async function checkDiscoverySources(
  req: PayloadRequest,
  {
    recipeId,
    householdId,
    sourceId,
    discoveryIds,
    overrideAccess,
  }: {
    recipeId: number | string | undefined;
    householdId: number | string;
    sourceId: number | string;
    discoveryIds: Array<number | string>;
    overrideAccess: boolean;
  },
) {
  if (discoveryIds.includes(sourceId)) {
    throw new Error("A Recipe's Source cannot also be one of its Discovery Sources.");
  }

  if (new Set(discoveryIds).size !== discoveryIds.length) {
    throw new Error("A Discovery Source is listed twice.");
  }

  const ids = [sourceId, ...discoveryIds];

  if (discoveryIds.length > 0) {
    const sources = await req.payload.find({
      collection: "sources",
      where: { id: { in: discoveryIds } },
      limit: discoveryIds.length,
      depth: 0,
      overrideAccess,
      req,
    });

    if (
      sources.docs.length !== discoveryIds.length ||
      sources.docs.some((source) => relationshipId(source.household) !== householdId)
    ) {
      throw new Error("A Recipe and its Discovery Sources must belong to the same Household.");
    }
  }

  const others = await req.payload.find({
    collection: "recipes",
    where: {
      and: [
        ...(recipeId ? [{ id: { not_equals: recipeId } }] : []),
        { or: [{ source: { in: ids } }, { alsoSeenOn: { in: ids } }] },
      ],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  });

  if (others.totalDocs > 0) {
    throw new Error("This Source already belongs to another Recipe.");
  }
}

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

  if (data.alsoSeenOn !== undefined || data.source !== undefined) {
    await checkDiscoverySources(req, {
      recipeId: originalDoc?.id,
      householdId,
      sourceId,
      discoveryIds: ((data.alsoSeenOn ?? originalDoc?.alsoSeenOn ?? []) as unknown[]).map(
        (value) => relationshipId(value as number | { id: number }),
      ),
      overrideAccess: !active,
    });
  }

  if (data.folders !== undefined) {
    data.folders = await requireHouseholdFolders(req, householdId, data.folders);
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

/** A deleted Recipe takes its stored translations along. */
const deleteRecipeTranslations: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await req.payload.delete({
    collection: "recipe-translations",
    where: { recipe: { equals: id } },
    overrideAccess: true,
    req,
  });
};

/** Recipe deletion removes the Stored videos of its Sources (best effort). */
const releaseRecipeVideos: CollectionAfterDeleteHook = async ({ doc, req }) => {
  if (doc?.source) {
    const { releaseRecipeVideos: release } = await import("../sources/source-video");
    await release(req, doc);
  }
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
    beforeDelete: [deleteRecipeTranslations],
    afterDelete: [releaseRecipeVideos],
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
      // Discovery Sources: where the Household found this Recipe (for
      // example the Instagram post that pointed to the creator's website).
      // The cooking instructions come from `source`.
      name: "alsoSeenOn",
      type: "relationship",
      relationTo: "sources",
      hasMany: true,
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
      // The original language of the Recipe's text (ISO 639-1, e.g. "it"):
      // set at Capture from the extraction, or at the first translation
      // request. Null while unknown.
      name: "language",
      type: "text",
      admin: { description: "Original language (ISO 639-1), e.g. de, en, it." },
    },
    {
      // When the running automatic translation was queued; null when none
      // runs (src/recipes/automatic-translation.ts).
      name: "translationQueuedAt",
      type: "date",
      admin: { readOnly: true, description: "Set while the automatic translation runs." },
    },
    {
      // The title of the stored, fresh translation into the signed-in
      // member's language; null otherwise. Lists show it instead of the
      // title; library text search matches both.
      name: "translatedTitle",
      type: "text",
      virtual: true,
      admin: { hidden: true },
      hooks: {
        afterRead: [({ req, siblingData }) => translatedTitleOf(req, siblingData)],
      },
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
      // The Recipe folders a Household member put this Recipe in. Never an
      // Estimate; nothing fills it automatically (ADR-0008).
      name: "folders",
      type: "relationship",
      relationTo: "recipe-folders",
      hasMany: true,
    },
    {
      // Set once estimates had their chance: at Capture confirmation, for a
      // written Recipe, or by `npm run recipes:estimate`, which skips it.
      name: "estimatesCheckedAt",
      type: "date",
      admin: {
        readOnly: true,
        description: "When missing values were last estimated (Capture or recipes:estimate).",
      },
    },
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
      // Filled by the Recipe-library search: the search's include
      // ingredient terms that the Recipe uses, in the search's order.
      name: "includeTermsUsed",
      type: "text",
      hasMany: true,
      virtual: true,
      admin: {
        hidden: true,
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
