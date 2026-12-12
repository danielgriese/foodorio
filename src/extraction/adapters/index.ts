import type { ExtractionAdapter } from "../types";
import { recipeWebsiteAdapter } from "./recipe-website";

/**
 * Ordered adapter registry: the first adapter whose `matches` returns true
 * handles the Source. Put specific adapters (Instagram, Cookidoo, photos)
 * before the generic recipe website adapter, which matches any URL.
 */
export const extractionAdapters: ExtractionAdapter[] = [recipeWebsiteAdapter];
