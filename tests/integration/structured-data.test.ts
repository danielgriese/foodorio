import { describe, expect, it } from "vitest";

import { parseRecipePage } from "../../src/extraction/structured-data";

const page = (jsonLd: unknown, head = "") => `<!doctype html><html><head>
<meta property="og:site_name" content="Example Kitchen">${head}
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head><body></body></html>`;

describe("parseRecipePage", () => {
  it("reads a Recipe from an @graph with referenced author and sections", () => {
    const { recipe } = parseRecipePage(
      page({
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "Person", "@id": "#chef", name: "Kim Cook" },
          {
            "@type": "Recipe",
            name: "Tomato soup",
            author: { "@id": "#chef" },
            image: ["https://example.com/small.jpg", { url: "https://example.com/big.jpg", width: 1600, height: 900 }],
            recipeYield: ["4", "4 bowls"],
            prepTime: "PT10M",
            cookTime: "PT1H5M",
            recipeIngredient: ["500 g Tomaten", "1 Zwiebel"],
            recipeInstructions: [
              {
                "@type": "HowToSection",
                name: "Soup",
                itemListElement: [{ "@type": "HowToStep", text: "Chop." }, { "@type": "HowToStep", text: "Simmer." }],
              },
            ],
            suitableForDiet: "https://schema.org/VeganDiet",
          },
        ],
      }),
      "https://example.com/soup",
    );

    expect(recipe?.method).toBe("json-ld");
    expect(recipe?.content).toMatchObject({
      title: "Tomato soup",
      creatorName: "Kim Cook",
      imageUrl: "https://example.com/big.jpg",
      servings: 4,
      prepTimeMinutes: 10,
      cookTimeMinutes: 65,
    });
    expect(recipe?.content.steps).toEqual([
      expect.objectContaining({ heading: "Soup", text: "Chop." }),
      expect.objectContaining({ text: "Simmer." }),
    ]);
    expect(recipe?.content.diets).toEqual(expect.arrayContaining(["vegan", "vegetarian"]));
  });

  it("falls back to page metadata when no Recipe exists", () => {
    const result = parseRecipePage(
      page({ "@type": "Article", headline: "News" }, '<meta property="og:title" content="A page">'),
      "https://example.com/news",
    );

    expect(result.recipe).toBeNull();
    expect(result.metadata).toMatchObject({ title: "A page", siteName: "Example Kitchen" });
  });
});
