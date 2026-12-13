import type {
  CollectionAfterDeleteHook,
  CollectionBeforeDeleteHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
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
import { randomUUID } from "node:crypto";

import { normalizeSourceUrl } from "../sources/source-url";
import { instagramPlaybackField, videoFields, videoReadAtField } from "./fields/video-fields";

const prepareSource: CollectionBeforeValidateHook = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (!data) {
    return data;
  }

  let householdId = data.household
    ? relationshipId(data.household)
    : originalDoc?.household
      ? relationshipId(originalDoc.household)
      : undefined;

  if (req.user && !isPayloadOperator(req)) {
    const active = await requireActiveHouseholdMembership(req);

    if (householdId !== undefined && householdId !== active.householdId) {
      throw new Error("A Source cannot belong to another Household.");
    }

    householdId = active.householdId;
    if (operation === "create") {
      data.household = householdId;
    }
  }

  if (!householdId) {
    throw new Error("A Source requires a Household.");
  }

  if (operation === "create") {
    const originalUrl = String(data.url ?? "").trim();

    if (!originalUrl) {
      // A Source without a URL (photos, pasted text, written by hand) is
      // unique by construction: each such Capture is its own Source.
      if (!data.kind || data.kind === "url") {
        throw new Error("A URL Source requires a URL.");
      }
      data.url = null;
      data.normalizedUrl = null;
      data.identityKey = `${householdId}:${data.kind}:${randomUUID()}`;
      return data;
    }

    const normalizedUrl = normalizeSourceUrl(originalUrl);

    data.kind = "url";
    data.url = originalUrl;
    data.normalizedUrl = normalizedUrl;
    data.identityKey = `${householdId}:${normalizedUrl}`;
  }

  return data;
};

const preventDeletingUsedSource: CollectionBeforeDeleteHook = async ({
  id,
  req,
}) => {
  const recipes = await req.payload.find({
    collection: "recipes",
    where: { or: [{ source: { equals: id } }, { alsoSeenOn: { in: [id] } }] },
    limit: 1,
    depth: 0,
    overrideAccess: !req.user || isPayloadOperator(req),
    req,
  });

  if (recipes.totalDocs > 0) {
    throw new Error("A Source in use by a Recipe cannot be deleted.");
  }
};

/** A deleted Source takes its Stored video with it (best effort). */
const releaseSourceVideo: CollectionAfterDeleteHook = async ({ doc, req }) => {
  if (doc?.videoStorageKey) {
    const { releaseVideo } = await import("../sources/source-video");
    await releaseVideo(req, doc.videoStorageKey);
  }
};

export const Sources: CollectionConfig = {
  slug: "sources",
  graphQL: {
    disableMutations: true,
  },
  admin: {
    useAsTitle: "url",
  },
  access: {
    admin: operatorOnly,
    create: activeHouseholdMember,
    read: activeHouseholdRecordsOnly,
    update: activeHouseholdRecordsOnly,
    delete: activeHouseholdRecordsOnly,
  },
  hooks: {
    beforeValidate: [prepareSource],
    beforeDelete: [preventDeletingUsedSource],
    afterDelete: [releaseSourceVideo],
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
      // How the Source is identified: by URL, or as its own unique Capture.
      name: "kind",
      type: "select",
      defaultValue: "url",
      options: [
        { label: "Web link", value: "url" },
        { label: "Photographed pages", value: "photo" },
        { label: "Pasted text", value: "text" },
        { label: "Written by hand", value: "manual" },
      ],
      access: { update: operatorOnlyField },
    },
    {
      // The creator's handle at the Source, e.g. "@minimalistbaker" for an
      // Instagram post. Shown for Discovery Sources ("Seen on Instagram").
      name: "creatorHandle",
      type: "text",
      access: { update: operatorOnlyField },
    },
    {
      // Book or magazine page(s) for photographed Sources, e.g. "42–43".
      name: "page",
      type: "text",
    },
    {
      // Member photos of the printed pages (photo Sources only).
      name: "photos",
      type: "upload",
      relationTo: "media",
      hasMany: true,
      access: { update: operatorOnlyField },
    },
    {
      name: "url",
      type: "text",
      access: {
        update: operatorOnlyField,
      },
    },
    {
      name: "normalizedUrl",
      type: "text",
      index: true,
      access: {
        create: operatorOnlyField,
        update: operatorOnlyField,
      },
    },
    {
      name: "identityKey",
      type: "text",
      required: true,
      unique: true,
      index: true,
      hidden: true,
      access: {
        create: operatorOnlyField,
        read: operatorOnlyField,
        update: operatorOnlyField,
      },
    },
    // Stored video of an Instagram post (src/sources/source-video.ts).
    ...videoFields,
    instagramPlaybackField,
    videoReadAtField,
  ],
};
