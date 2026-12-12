import type { ExtractionAdapter } from "../types";
import { cookidooAdapter } from "./cookidoo";
import { instagramAdapter } from "./instagram";
import { pastedTextAdapter } from "./pasted-text";
import { photoPagesAdapter } from "./photo-pages";
import { recipeWebsiteAdapter } from "./recipe-website";

/**
 * Ordered adapter registry: the first adapter whose `matches` returns true
 * handles the Source. Put specific adapters (Instagram, Cookidoo, photos)
 * before the generic recipe website adapter, which matches any URL.
 */
export const extractionAdapters: ExtractionAdapter[] = [
  pastedTextAdapter,
  photoPagesAdapter,
  instagramAdapter,
  cookidooAdapter,
  recipeWebsiteAdapter,
];
