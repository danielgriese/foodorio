import { hasRecipeContent } from "../../recipes/recipe-savability";
import { extractWithModel, MODEL_NOT_CONFIGURED_WARNING } from "../llm";
import { isWebSource, readSourcePage } from "../source-page";
import { parseRecipePage, readableText } from "../structured-data";
import type { ExtractionAdapter, ExtractionResult } from "../types";
import { memberMessage } from "../../i18n/server-messages";

const MAX_PAGE_BYTES = 6_000_000;

export function siteName(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

/** The member message for a server-fetched page that is marked as paywalled. */
export function paywallMessage(url: string): string {
  return memberMessage("capture.paywalled", { site: siteName(url) });
}

export type RecipeWebPage = {
  html: string;
  finalUrl: string;
  contentType: string | null;
  /**
   * True when Foodorio's server fetched the page; false for a page the
   * member's own browser sent (bookmarklet, the member's own subscription).
   */
  serverFetched: boolean;
};

/**
 * Reads a recipe web page that is already loaded: schema.org JSON-LD /
 * Microdata first, then model-assisted reading of the page text, then Open
 * Graph metadata only. A server-fetched page marked as not free
 * (`isAccessibleForFree: false`) stops at its metadata: Foodorio never
 * imports a Recipe from behind a paywall.
 */
export async function readRecipeWebPage(page: RecipeWebPage): Promise<ExtractionResult> {
  if (page.contentType && !/html|xml/i.test(page.contentType)) {
    throw new Error(memberMessage("capture.notWebPage"));
  }

  const { html } = page;
  const { recipe, metadata, access } = parseRecipePage(html, page.finalUrl);
  const warnings: string[] = [];

  if (page.serverFetched && access === "paywalled") {
    return {
      content: {
        title: recipe?.content.title ?? metadata.title,
        description: metadata.description ?? recipe?.content.description ?? null,
        imageUrl: recipe?.content.imageUrl ?? metadata.imageUrl,
        publisher: metadata.siteName ?? recipe?.content.publisher ?? null,
        creatorName: recipe?.content.creatorName ?? null,
      },
      warnings: [paywallMessage(page.finalUrl)],
      method: "page-metadata",
      access: "paywalled",
    };
  }

  if (recipe && hasRecipeContent(recipe.content)) {
    warnings.push(...recipe.warnings);

    if (!recipe.content.imageUrl) {
      warnings.push(memberMessage("capture.noRecipeImage"));
    }

    return { content: recipe.content, warnings, method: recipe.method };
  }

  warnings.push(memberMessage("capture.noStructuredData"));
  const text = readableText(html);
  const assisted = text
    ? await extractWithModel({
        text,
        hint: `Recipe web page ${page.finalUrl}${metadata.title ? ` titled "${metadata.title}"` : ""}`,
      })
    : null;

  if (assisted && hasRecipeContent(assisted.content)) {
    return {
      content: {
        ...assisted.content,
        title: assisted.content.title ?? metadata.title,
        imageUrl: metadata.imageUrl,
        publisher: metadata.siteName,
      },
      warnings: [...warnings, ...assisted.warnings],
      method: "model-assisted",
      classified: assisted.classified,
      language: assisted.language,
      estimates: assisted.estimates,
    };
  }

  if (!metadata.title && !metadata.imageUrl) {
    throw new Error(memberMessage("capture.noRecipeOnPage"));
  }

  return {
    content: {
      title: recipe?.content.title ?? metadata.title,
      description: metadata.description,
      imageUrl: metadata.imageUrl,
      publisher: metadata.siteName,
    },
    warnings: [
      ...warnings,
      ...(assisted?.warnings ?? [MODEL_NOT_CONFIGURED_WARNING]),
    ].filter((warning, index, all) => all.indexOf(warning) === index),
    method: "page-metadata",
  };
}

/**
 * Generic recipe website. Matches every HTTP(S) URL, so it must stay last
 * in the adapter list. Pages from the member's browser (`kind: "page"`) are
 * read as the member sees them, with their own subscription.
 */
export const recipeWebsiteAdapter: ExtractionAdapter = {
  name: "recipe-website",
  matches: isWebSource,
  async extract(input): Promise<ExtractionResult> {
    if (!isWebSource(input)) {
      throw new Error("The recipe-website adapter needs a URL.");
    }

    const page = await readSourcePage(input, { maxBytes: MAX_PAGE_BYTES });
    return readRecipeWebPage({ ...page, serverFetched: input.kind === "url" });
  },
};
