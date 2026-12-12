import { hasRecipeContent } from "../../recipes/recipe-savability";
import { extractWithModel } from "../llm";
import type { ExtractionAdapter, ExtractionResult } from "../types";

/**
 * Recipe text a member pasted (a copied caption, or a page that blocks
 * automated reading). Model-assisted extraction only; no network access.
 */
const MAX_TEXT_CHARS = 60_000;

export const pastedTextAdapter: ExtractionAdapter = {
  name: "pasted-text",
  matches: (input) => input.kind === "text",
  async extract(input): Promise<ExtractionResult> {
    if (input.kind !== "text" || !input.text.trim()) {
      throw new Error("Paste the recipe text first.");
    }

    const assisted = await extractWithModel({
      text: input.text.slice(0, MAX_TEXT_CHARS),
      hint: input.url
        ? `Text a household member copied from ${input.url}`
        : "Text a household member pasted",
    });

    // Ingredients or steps alone make a ready draft; only nothing at all fails.
    if (!hasRecipeContent(assisted.content)) {
      throw new Error(
        "No recipe was recognized in the pasted text. Check the text, or complete the recipe manually.",
      );
    }

    return assisted;
  },
};
