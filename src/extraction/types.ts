import type { InstagramPlayback } from "../sources/instagram-embed";
import type { PartialRecipeContent } from "../recipes/recipe-content";
import type { RecipeEstimates } from "../recipes/recipe-estimates";

/**
 * Source-processing seam
 * ======================
 *
 * Every Capture runs `extractRecipe(input)` (see ./index.ts). It picks the
 * first adapter in ./adapters/index.ts whose `matches(input)` returns true
 * and returns that adapter's draft content plus warnings.
 *
 * To support a new kind of Source (Instagram, Cookidoo, photos):
 *   1. Add one file in ./adapters/ that exports an `ExtractionAdapter`.
 *   2. Register it in the `extractionAdapters` list in ./adapters/index.ts,
 *      before the generic `recipeWebsiteAdapter` (which matches any URL).
 *
 * Adapter contract:
 *   - Return whatever content you found; `extractRecipe` normalizes it and
 *     parses ingredient lines that only carry their original wording.
 *   - Return partial content (ingredients only, steps only) instead of
 *     failing; `extractRecipe` adds warnings that name what is missing.
 *   - Report other partial results as `warnings` (shown to the member).
 *   - Set `classified` when the model already inferred diets, course,
 *     cuisine, occasion, tags, and estimates; otherwise `extractRecipe`
 *     classifies the content.
 *   - Put only values the Source states in `content`. Inferred values go
 *     in `estimates`; `extractRecipe` fills only what the Source left
 *     empty and lists those fields (src/recipes/recipe-estimates.ts).
 *   - Throw an Error only when nothing usable came back; its message is
 *     shown on the failed Capture draft.
 *   - Never bypass logins, paywalls, or crawler restrictions.
 *   - Reuse `fetchPublic` (src/sources/public-fetch.ts) for network access
 *     and `extractWithModel` (./llm) for model-assisted interpretation.
 */
export type ExtractionImage = {
  mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  /** Base64-encoded image bytes. */
  data: string;
};

export type SourceInput =
  | { kind: "url"; url: string; normalizedUrl: string }
  /**
   * A web page as the member's own browser loaded it (bookmarklet), for
   * Sources that block automated reading or need the member's login. URL
   * adapters read `html` instead of fetching.
   */
  | { kind: "page"; url: string; normalizedUrl: string; html: string }
  /** Recipe text a member pasted, optionally with the Source URL it came from. */
  | { kind: "text"; text: string; url?: string | null }
  /** Member photos of one or more book or magazine pages. */
  | { kind: "images"; images: ExtractionImage[]; note?: string };

export type ExtractionMethod =
  | "json-ld"
  | "microdata"
  | "page-metadata"
  | "model-assisted"
  | (string & {});

export type ExtractionResult = {
  content: PartialRecipeContent;
  warnings: string[];
  method: ExtractionMethod;
  /**
   * True when the model already inferred diets, course, cuisine, occasion,
   * tags, and estimates. Otherwise `extractRecipe` runs one small
   * classification call.
   */
  classified?: boolean;
  /** Model-inferred values for what the Source does not state. */
  estimates?: RecipeEstimates;
  /**
   * Photo input only: the 0-based index of the photo that mainly shows the
   * finished dish, or null. It becomes the suggested Recipe image.
   */
  dishPhotoIndex?: number | null;
  /**
   * "paywalled": a server-fetched page marked as not free. The result keeps
   * only title, image, description, and site name; no ingredients or steps.
   */
  access?: "paywalled";
  /**
   * The recipe page the submitted Source points to (for example the
   * creator's website page named in an Instagram caption). It becomes the
   * Recipe's Source; the submitted Source becomes its Discovery Source.
   * `contentRead` is true when `content` came from this page.
   */
  linkedPage?: { url: string; contentRead: boolean };
  /** The creator's handle at the submitted Source, e.g. "@minimalistbaker". */
  sourceCreator?: string | null;
  /**
   * The Source points elsewhere for the full Recipe (an Instagram caption
   * with "link in bio"). The Capture workflow then searches the creator's
   * website in its own bounded step (./link-follow).
   */
  followUp?: FollowUp;
  /**
   * The post's video file as the Source shares it publicly (an Instagram
   * embed page's signed `video_url`). The Capture workflow may store it in
   * its own optional step. The URL expires: never store it.
   */
  video?: SourceVideoCandidate;
  /** Whether the post's public embed plays in place (Instagram). */
  instagramPlayback?: InstagramPlayback;
  /** The language of the recipe text (ISO 639-1), when the model read it. */
  language?: string | null;
};

export type SourceVideoCandidate = {
  /** Signed, short-lived CDN URL of a progressive MP4. */
  url: string;
  durationSeconds: number | null;
  /** More video slides of a carousel that are not handled. */
  otherVideos: number;
};

export type FollowUp = {
  caption: string;
  /** Creator handle without "@". */
  handle: string | null;
  /** Short dish name to look for. */
  dishName: string | null;
};

/**
 * Model-inferred suggestions for a Capture draft: tags, plus classification
 * (diets, course, cuisine, occasion) and estimates as RecipeEstimates.
 */
export type RecipeClassification = {
  /** The language of the recipe text (ISO 639-1), when the model said. */
  language?: string | null;
  tags: string[];
  estimates: RecipeEstimates;
};

export interface ExtractionAdapter {
  /** Stable identifier stored on the Capture draft for diagnostics. */
  name: string;
  matches(input: SourceInput): boolean;
  extract(input: SourceInput): Promise<ExtractionResult>;
}
