import { describe, expect, it, vi } from "vitest";

import type { ExtractionAdapter, ExtractionResult } from "../../src/extraction";
import { extractRecipe } from "../../src/extraction";
import { pastedTextAdapter } from "../../src/extraction/adapters/pasted-text";
import { extractWithModel } from "../../src/extraction/llm";
import { courseFromText, cuisineFromText } from "../../src/recipes/recipe-classification";
import { RECIPE_CONTENT_GAP_WARNINGS } from "../../src/recipes/recipe-savability";

vi.mock("../../src/extraction/llm", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/extraction/llm")>()),
  extractWithModel: vi.fn(),
}));

function adapter(result: ExtractionResult): ExtractionAdapter {
  return { name: "fake", matches: () => true, extract: async () => result };
}

const input = { kind: "url" as const, url: "https://example.com/r", normalizedUrl: "https://example.com/r" };
const suggestion = {
  tags: ["pasta", "quick"],
  estimates: {
    diets: ["vegetarian" as const],
    course: "dessert" as const,
    cuisine: "italian" as const,
  },
};

describe("extractRecipe", () => {
  it("classifies content read without the model; stated values win", async () => {
    const classify = vi.fn(async () => suggestion);
    const extraction = await extractRecipe(
      input,
      [
        adapter({
          content: {
            title: "Pesto pasta",
            course: "Hauptgericht",
            tags: ["pesto", "nudeln", "einfach", "schnell", "sommer", "basilikum"],
            ingredients: [{ original: "200 g Spaghetti" }],
          },
          warnings: [],
          method: "json-ld",
        }),
      ],
      classify,
    );

    expect(classify).toHaveBeenCalledTimes(1);
    expect(extraction.content).toMatchObject({
      course: "main",
      cuisine: "italian",
      diets: ["vegetarian"],
      tags: ["pasta", "quick"],
      servings: null,
      totalTimeMinutes: null,
    });
    // The stated course is no estimate; the suggested cuisine and diets are.
    expect(extraction.estimated).toEqual(["cuisine", "diets"]);
    expect(extraction.warnings).toEqual([RECIPE_CONTENT_GAP_WARNINGS.instructions]);
  });

  it("does not classify again when the model already did, or when nothing was found", async () => {
    const classify = vi.fn(async () => suggestion);

    await extractRecipe(
      input,
      [
        adapter({
          content: { title: "Soup", steps: [{ text: "Simmer." }], course: "soup" },
          warnings: [],
          method: "model-assisted",
          classified: true,
        }),
      ],
      classify,
    );
    const empty = await extractRecipe(
      input,
      [adapter({ content: { title: "Reel" }, warnings: [], method: "page-metadata" })],
      classify,
    );

    expect(classify).not.toHaveBeenCalled();
    expect(empty.warnings.join(" ")).toMatch(/No ingredients or preparation steps/);
  });

  it("keeps the Capture when classification fails", async () => {
    const extraction = await extractRecipe(
      input,
      [
        adapter({
          content: { title: "Bread", ingredients: [{ original: "500 g flour" }], steps: [{ text: "Bake." }] },
          warnings: [],
          method: "json-ld",
        }),
      ],
      async () => {
        throw new Error("rate limited");
      },
    );

    expect(extraction.content.ingredients).toHaveLength(1);
    expect(extraction.warnings.join(" ")).toMatch(/could not be suggested/);
  });
});

describe("pasted text", () => {
  it("makes a ready draft from ingredients alone and fails only on nothing usable", async () => {
    vi.mocked(extractWithModel).mockResolvedValueOnce({
      content: { title: "Pesto", ingredients: [{ original: "1 Bund Basilikum" }], steps: [] },
      warnings: [],
      method: "model-assisted",
      classified: true,
    });
    await expect(
      pastedTextAdapter.extract({ kind: "text", text: "Pesto: 1 Bund Basilikum" }),
    ).resolves.toMatchObject({ content: { title: "Pesto" } });

    vi.mocked(extractWithModel).mockResolvedValueOnce({
      content: { title: null },
      warnings: [],
      method: "model-assisted",
    });
    await expect(
      pastedTextAdapter.extract({ kind: "text", text: "Link in bio for the recipe!" }),
    ).rejects.toThrow("No recipe was recognized");
  });
});

describe("classification vocabulary", () => {
  it("maps free text to presets after normalisation, or to null", () => {
    expect(courseFromText("Hauptgericht")).toBe("main");
    expect(courseFromText("Main course")).toBe("main");
    expect(courseFromText(["Vegetarisch", "Nachspeise"])).toBe("dessert");
    expect(courseFromText("Sauce & basics")).toBe("sauce");
    expect(cuisineFromText("Italienisch")).toBe("italian");
    expect(cuisineFromText("italienische Küche")).toBe("italian");
    expect(cuisineFromText("Middle Eastern")).toBe("middleEastern");
    expect(cuisineFromText("Asiatisch")).toBeNull();
    expect(courseFromText("")).toBeNull();
  });
});
