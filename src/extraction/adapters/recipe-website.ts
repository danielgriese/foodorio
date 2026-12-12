import { fetchPublic } from "../../sources/public-fetch";
import { extractWithModel, MODEL_NOT_CONFIGURED_WARNING } from "../llm";
import { parseRecipePage, readableText } from "../structured-data";
import type { ExtractionAdapter, ExtractionResult } from "../types";

const MAX_PAGE_BYTES = 6_000_000;

/**
 * Generic recipe website: schema.org JSON-LD / Microdata first, then
 * model-assisted reading of the page text, then Open Graph metadata only.
 * Matches every HTTP(S) URL, so it must stay last in the adapter list.
 */
export const recipeWebsiteAdapter: ExtractionAdapter = {
  name: "recipe-website",
  matches: (input) => input.kind === "url",
  async extract(input): Promise<ExtractionResult> {
    if (input.kind !== "url") {
      throw new Error("The recipe-website adapter needs a URL.");
    }

    const page = await fetchPublic(input.normalizedUrl, {
      accept: "text/html,application/xhtml+xml",
      maxBytes: MAX_PAGE_BYTES,
    });

    if (page.contentType && !/html|xml/i.test(page.contentType)) {
      throw new Error("The Source is not a web page.");
    }

    const html = page.body.toString("utf8");
    const { recipe, metadata } = parseRecipePage(html, page.finalUrl);
    const warnings: string[] = [];

    if (recipe && (recipe.content.ingredients?.length ?? 0) > 0) {
      warnings.push(...recipe.warnings);

      if ((recipe.content.steps?.length ?? 0) === 0) {
        warnings.push("No preparation steps were found in the page data.");
      }

      if (!recipe.content.imageUrl) {
        warnings.push("No recipe image was found.");
      }

      return { content: recipe.content, warnings, method: recipe.method };
    }

    warnings.push("The page has no structured recipe data.");
    const text = readableText(html);
    const assisted = text
      ? await extractWithModel({
          text,
          hint: `Recipe web page ${page.finalUrl}${metadata.title ? ` titled "${metadata.title}"` : ""}`,
        })
      : null;

    if (assisted && (assisted.content.ingredients?.length ?? 0) > 0) {
      return {
        content: {
          ...assisted.content,
          title: assisted.content.title ?? metadata.title,
          imageUrl: metadata.imageUrl,
          publisher: metadata.siteName,
        },
        warnings: [...warnings, ...assisted.warnings],
        method: "model-assisted",
      };
    }

    if (!metadata.title && !metadata.imageUrl) {
      throw new Error("No recipe could be read from this page.");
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
        "Add the ingredients and steps manually, or retry later.",
      ].filter((warning, index, all) => all.indexOf(warning) === index),
      method: "page-metadata",
    };
  },
};
