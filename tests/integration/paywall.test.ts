import { readFile } from "node:fs/promises";

import { afterEach, describe, expect, it, vi } from "vitest";

import { extractRecipe } from "../../src/extraction";
import { recipeWebsiteAdapter } from "../../src/extraction/adapters/recipe-website";
import { parseRecipePage } from "../../src/extraction/structured-data";
import { fetchPublic } from "../../src/sources/public-fetch";
import { assessRecipeSavability } from "../../src/recipes/recipe-savability";

vi.mock("../../src/sources/public-fetch", () => ({ fetchPublic: vi.fn() }));

const fixture = (name: string) =>
  readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

function serve(html: string, finalUrl: string) {
  vi.mocked(fetchPublic).mockResolvedValue({
    body: Buffer.from(html),
    contentType: "text/html; charset=utf-8",
    finalUrl,
  });
}

const url = "https://cooking.example.com/recipes/cookies";
const noClassification = async () => null;

afterEach(() => {
  vi.mocked(fetchPublic).mockReset();
});

describe("paywalled recipe pages", () => {
  it("marks isAccessibleForFree: false on the Recipe or inside hasPart as paywalled", async () => {
    expect(parseRecipePage(await fixture("paywalled-recipe.html"), url).access).toBe("paywalled");
    expect(parseRecipePage(await fixture("paywalled-haspart.html"), url).access).toBe("paywalled");
    expect(
      parseRecipePage(
        '<script type="application/ld+json">{"@type":"Recipe","name":"Free","isAccessibleForFree":true}</script>',
        url,
      ).access,
    ).toBe("free");
  });

  it("does not import a Recipe from a server-fetched paywalled page", async () => {
    serve(await fixture("paywalled-recipe.html"), url);

    const extraction = await extractRecipe(
      { kind: "url", url, normalizedUrl: url },
      undefined,
      noClassification,
    );

    expect(extraction.access).toBe("paywalled");
    expect(extraction.content).toMatchObject({
      title: "Chocolate Chip Cookies",
      imageUrl: "https://cooking.example.com/cookies.jpg",
      publisher: "Paywall Kitchen",
      ingredients: [],
      steps: [],
    });
    expect(extraction.warnings).toEqual([
      "This Recipe is behind a paywall on cooking.example.com. Use Save to Foodorio in your browser, paste the text, or save it as a link.",
    ]);
    // The member can still keep it as a link to its Source.
    expect(assessRecipeSavability(extraction.content, { hasSourceLink: true })).toMatchObject({
      savable: true,
      linkOnly: true,
    });
  });

  it("applies the rule to hasPart paywall markers", async () => {
    serve(await fixture("paywalled-haspart.html"), url);

    const result = await recipeWebsiteAdapter.extract({ kind: "url", url, normalizedUrl: url });

    expect(result.access).toBe("paywalled");
    expect(result.content.ingredients ?? []).toEqual([]);
  });

  it("imports the page the member's own browser sent (bookmarklet)", async () => {
    const result = await recipeWebsiteAdapter.extract({
      kind: "page",
      url,
      normalizedUrl: url,
      html: await fixture("paywalled-recipe.html"),
    });

    expect(fetchPublic).not.toHaveBeenCalled();
    expect(result.access).toBeUndefined();
    expect(result.content.ingredients).toHaveLength(3);
  });
});
