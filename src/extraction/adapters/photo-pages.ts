import { hasRecipeContent } from "../../recipes/recipe-savability";
import { extractWithModel } from "../llm";
import type { ExtractionAdapter, ExtractionResult } from "../types";

/**
 * Member photos of printed book or magazine pages, read by a vision model.
 * Pages are given in order; the recipe may continue across them.
 */
export const photoPagesAdapter: ExtractionAdapter = {
  name: "photo-pages",
  matches: (input) => input.kind === "images",
  async extract(input): Promise<ExtractionResult> {
    if (input.kind !== "images" || input.images.length === 0) {
      throw new Error("Add at least one photo of the recipe page.");
    }

    const assisted = await extractWithModel({
      images: input.images,
      text: input.note,
      hint: [
        `${input.images.length} photo(s) of printed cookbook or magazine pages, in page order; one recipe may continue across pages. A photo may instead show only the finished dish.`,
        "Read printed text only (it may be German or English). Keep ingredient lines and steps word for word in the printed language.",
        "Ignore other recipes, ads, and captions on the same pages unless they belong to the main recipe.",
      ].join(" "),
    });

    if (!hasRecipeContent(assisted.content)) {
      throw new Error(
        "No recipe was recognized in the photos. Retake them sharper and closer, or complete the recipe manually.",
      );
    }

    return assisted;
  },
};
