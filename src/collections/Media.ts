import type { CollectionConfig } from "payload";

import {
  activeHouseholdMember,
  operatorOnly,
} from "../access/household-access";
import { mediaUploadConfig } from "../media/media-storage";

/**
 * Images: cached Source images today, member photo uploads later. Cached
 * Source media uses opaque public URLs (ADR 0002). Product writes go through
 * trusted application operations; members may only create (future uploads).
 */
export const Media: CollectionConfig = {
  slug: "media",
  access: {
    read: () => true,
    create: activeHouseholdMember,
    update: operatorOnly,
    delete: operatorOnly,
  },
  fields: [
    {
      name: "alt",
      type: "text",
    },
    {
      name: "sourceUrl",
      type: "text",
      index: true,
      admin: { description: "Remote URL this image was cached from." },
    },
  ],
  upload: mediaUploadConfig,
};
