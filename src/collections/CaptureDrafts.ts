import type {
  CollectionAfterDeleteHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
} from "payload";

import {
  activeHouseholdMember,
  activeHouseholdRecordsOnly,
  assignActiveHousehold,
  operatorOnly,
  operatorOnlyField,
  relationshipId,
} from "../access/household-access";
import { requireHouseholdFolders } from "../recipes/recipe-folder-rules";
import { recipeContentFields } from "./fields/recipe-content-fields";
import { instagramPlaybackField, videoFields, videoReadAtField } from "./fields/video-fields";

/**
 * A discarded draft releases its Stored video; a confirmed draft handed it
 * to its Source first, so the file stays.
 */
const releaseDraftVideo: CollectionAfterDeleteHook = async ({ doc, req }) => {
  if (doc?.videoStorageKey) {
    const { releaseVideo } = await import("../sources/source-video");
    await releaseVideo(req, doc.videoStorageKey);
  }
};

/** Runs after `assignActiveHousehold`, so `household` is settled. */
const checkDraftFolders: CollectionBeforeValidateHook = async ({
  data,
  originalDoc,
  req,
}) => {
  if (data?.folders !== undefined) {
    data.folders = await requireHouseholdFolders(
      req,
      relationshipId(data.household ?? originalDoc?.household),
      data.folders,
    );
  }

  return data;
};

/**
 * A Capture draft: a temporary, Household-visible record of an active
 * Capture. It never appears in the Recipe library; confirming it creates
 * the Source snapshot and creates or enriches the Recipe, then deletes it.
 * Product writes go through src/capture/capture-drafts.ts.
 */
export const CaptureDrafts: CollectionConfig = {
  slug: "capture-drafts",
  graphQL: {
    singularName: "CaptureDraft",
    pluralName: "CaptureDrafts",
    disableMutations: true,
  },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "status", "sourceUrl", "updatedAt"],
  },
  access: {
    admin: operatorOnly,
    create: activeHouseholdMember,
    read: activeHouseholdRecordsOnly,
    update: activeHouseholdRecordsOnly,
    delete: activeHouseholdRecordsOnly,
  },
  hooks: {
    beforeValidate: [assignActiveHousehold, checkDraftFolders],
    afterDelete: [releaseDraftVideo],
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
      // Set when the draft enriches an existing (link-only) Recipe.
      name: "recipe",
      type: "relationship",
      relationTo: "recipes",
      access: { update: operatorOnlyField },
    },
    {
      name: "createdBy",
      type: "relationship",
      relationTo: "household-memberships",
      required: true,
      access: { update: operatorOnlyField },
    },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "processing",
      index: true,
      options: [
        { label: "Processing", value: "processing" },
        { label: "Ready for review", value: "ready" },
        { label: "Failed", value: "failed" },
      ],
    },
    {
      name: "kind",
      type: "select",
      defaultValue: "url",
      options: [
        { label: "Web link", value: "url" },
        { label: "Pasted text", value: "text" },
        { label: "Photographed pages", value: "photo" },
        { label: "Page from the member's browser", value: "page" },
      ],
    },
    {
      // Page HTML sent by the member's browser (bookmarklet), size-capped.
      name: "pageHtml",
      type: "textarea",
      hidden: true,
      // Payload's default text limit is 40,000 characters; pages are larger.
      maxLength: 2_000_000,
    },
    {
      // Recipe text the member pasted; also the fallback for blocked links.
      name: "pastedText",
      type: "textarea",
      maxLength: 60_000,
    },
    {
      // Member photos of printed pages, in page order.
      name: "photos",
      type: "upload",
      relationTo: "media",
      hasMany: true,
    },
    {
      // Recipe image bytes the member's browser supplied with a bookmarklet
      // page (for image hosts that refuse Foodorio's server).
      name: "suppliedImage",
      type: "upload",
      relationTo: "media",
      admin: { readOnly: true },
    },
    {
      // Book or magazine page(s), entered at review for photo Captures.
      name: "sourcePage",
      type: "text",
    },
    {
      name: "sourceUrl",
      type: "text",
      admin: { description: "Submitted Source URL; empty for photo Captures." },
    },
    {
      name: "normalizedUrl",
      type: "text",
      index: true,
    },
    {
      // The recipe page the submitted Source points to (for example the
      // creator's website page for an Instagram post). On confirm it becomes
      // the Recipe's Source and the submitted URL its Discovery Source.
      name: "linkedUrl",
      type: "text",
      access: { update: operatorOnlyField },
    },
    {
      name: "linkedNormalizedUrl",
      type: "text",
      index: true,
      access: { update: operatorOnlyField },
    },
    {
      // True when the draft content was read from the linked page (it then
      // gets the Source snapshot); false when it came from the submitted one.
      name: "linkedContent",
      type: "checkbox",
      defaultValue: false,
      access: { update: operatorOnlyField },
    },
    {
      // The creator's handle at the submitted Source, e.g. "@minimalistbaker".
      name: "creatorHandle",
      type: "text",
      access: { update: operatorOnlyField },
    },
    {
      // Follow the link: the search for the Recipe on the creator's
      // website (src/extraction/link-follow). Written by the workflow.
      name: "linkSearch",
      type: "group",
      access: { update: operatorOnlyField },
      fields: [
        {
          name: "state",
          type: "select",
          options: [
            { label: "Found and extracted", value: "found" },
            { label: "Found but paywalled", value: "paywalled" },
            { label: "Behind a newsletter sign-up", value: "gated" },
            { label: "Blocked for automated reading", value: "blocked" },
            { label: "Website found, Recipe not found", value: "notFound" },
            { label: "No website found", value: "noWebsite" },
            { label: "Candidates for the member", value: "candidates" },
            { label: "Search failed", value: "failed" },
          ],
        },
        { name: "message", type: "text" },
        { name: "site", type: "text" },
        { name: "handle", type: "text" },
        { name: "dishName", type: "text" },
        { name: "caption", type: "textarea", maxLength: 20_000 },
        {
          name: "candidates",
          type: "array",
          fields: [
            { name: "url", type: "text", required: true },
            { name: "title", type: "text" },
          ],
        },
        {
          // The member's next request: read a picked candidate, or search
          // the (newly entered) Creator website again.
          name: "rerun",
          type: "select",
          options: [
            { label: "Read the picked page", value: "pick" },
            { label: "Search again", value: "search" },
          ],
        },
        { name: "pickedUrl", type: "text" },
        { name: "fetches", type: "number" },
        { name: "durationMs", type: "number" },
      ],
    },
    {
      name: "identityKey",
      type: "text",
      unique: true,
      hidden: true,
      admin: { description: "Household + normalized URL; one draft per Source." },
    },
    {
      name: "attempt",
      type: "number",
      required: true,
      defaultValue: 1,
      admin: { description: "Extraction attempt; stale jobs skip themselves." },
    },
    {
      name: "extractionMethod",
      type: "text",
    },
    {
      name: "warnings",
      type: "text",
      hasMany: true,
    },
    {
      name: "errorMessage",
      type: "text",
    },
    {
      name: "extracted",
      type: "json",
      hidden: true,
      admin: {
        description:
          "Unedited extraction result; becomes the immutable Source snapshot.",
      },
    },
    { name: "title", type: "text" },
    ...recipeContentFields,
    {
      // The Recipe folders a member chose in the review; the Recipe gets
      // them at confirmation. Foodorio suggests none.
      name: "folders",
      type: "relationship",
      relationTo: "recipe-folders",
      hasMany: true,
    },
    // The post's Stored video, until confirm hands it to the Source.
    ...videoFields,
    instagramPlaybackField,
    videoReadAtField,
  ],
};
