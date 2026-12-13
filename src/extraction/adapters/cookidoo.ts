import { load, type CheerioAPI } from "cheerio";

import type {
  RecipeDifficulty,
  RecipeIngredientContent,
} from "../../recipes/recipe-content";
import { isWebSource, readSourcePage, type WebSourceInput } from "../source-page";
import { parseRecipePage } from "../structured-data";
import type { ExtractionAdapter, ExtractionResult, SourceInput } from "../types";

/**
 * Cookidoo (Thermomix) recipe pages, per docs/research/cookidoo-capture.md.
 * Reads only the logged-out preview: title, image, times, yield, categories
 * (JSON-LD) and the visible ingredient rows (they keep optional ingredients
 * and preparation notes that JSON-LD drops). The preparation steps are
 * restricted to Cookidoo members, so the Recipe hands off to Cookidoo for
 * cooking (`instructionsHandoff`) instead of copying them.
 */
// The locale segment is `nl-BE`, `fr-BE`, `en-GB`, `de-DE`, ...; some hosts use a bare language (`en`).
const RECIPE_PATH = /^\/recipes\/recipe\/([a-z]{2}(?:-[A-Za-z]{2})?)\/(r\d+)/;
const MAX_PAGE_BYTES = 4_000_000;

const DIFFICULTIES: Record<string, RecipeDifficulty> = {
  einfach: "easy",
  easy: "easy",
  facile: "easy",
  mittel: "medium",
  medium: "medium",
  moyen: "medium",
  aufwendig: "hard",
  advanced: "hard",
  difficile: "hard",
};

function isCookidooRecipe(input: SourceInput): input is WebSourceInput {
  if (!isWebSource(input)) {
    return false;
  }

  const url = new URL(input.normalizedUrl);
  return /(^|\.)cookidoo\.[a-z.]+$/i.test(url.hostname) && RECIPE_PATH.test(url.pathname);
}

function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Visible ingredient rows: "40 g Zwiebel, halbiert". */
function readIngredientRows($: CheerioAPI): RecipeIngredientContent[] {
  const rows: RecipeIngredientContent[] = [];

  $("#ingredients-section .recipe-content__inner-section").each((_, section) => {
    const heading =
      squash($(section).find("h5, h6, .recipe-content__inner-title").first().text()) || null;

    $(section)
      .find("recipe-ingredient")
      .each((index, row) => {
        const name = squash($(row).find(".recipe-ingredient__name").text());
        const description = squash($(row).find(".recipe-ingredient__description").text());
        const amount = squash($(row).find(".recipe-ingredient__amount").text());

        if (!name) {
          return;
        }

        rows.push({
          heading: index === 0 ? heading : null,
          original: [amount, description ? `${name}, ${description}` : name]
            .filter(Boolean)
            .join(" "),
        });
      });
  });

  return rows;
}

function looksGated(html: string, finalUrl: string): boolean {
  return /\/(ciam|login|profile\/login)/.test(new URL(finalUrl).pathname) ||
    (!html.includes("ingredients-section") && /ciam\/login|anmelden/i.test(html));
}

export const cookidooAdapter: ExtractionAdapter = {
  name: "cookidoo",
  matches: isCookidooRecipe,
  async extract(input): Promise<ExtractionResult> {
    if (!isCookidooRecipe(input)) {
      throw new Error("This is not a Cookidoo recipe link.");
    }

    const page = await readSourcePage(input, { maxBytes: MAX_PAGE_BYTES });
    const { html } = page;
    const { recipe, metadata } = parseRecipePage(html, page.finalUrl);
    const $ = load(html);
    const warnings: string[] = [];

    if (looksGated(html, page.finalUrl) || (!recipe && !metadata.title)) {
      throw new Error(
        "Cookidoo shows this recipe only to signed-in members. Paste the recipe text instead, or keep the link.",
      );
    }

    const rows = readIngredientRows($);
    const ingredients = rows.length > 0 ? rows : (recipe?.content.ingredients ?? []);

    if (ingredients.length === 0) {
      warnings.push(
        "Cookidoo shows the ingredients only to signed-in members.",
      );
    }

    const difficulty =
      DIFFICULTIES[squash($("rdp-difficulty").text()).toLowerCase()] ??
      recipe?.content.difficulty ??
      null;
    const title =
      recipe?.content.title ?? (squash($("h1.recipe-card__name").text()) || metadata.title);

    warnings.push(
      "Cookidoo keeps the preparation steps for its members. Cook with “Open in Cookidoo”.",
    );

    return {
      content: {
        ...recipe?.content,
        title,
        description: null,
        imageUrl: recipe?.content.imageUrl ?? metadata.imageUrl,
        ingredients,
        steps: [],
        difficulty,
        publisher: "Cookidoo",
        creatorName: null,
        instructionsHandoff: true,
      },
      warnings,
      method: recipe?.method ?? "page-metadata",
    };
  },
};
