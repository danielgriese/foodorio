import { describe, expect, it } from "vitest";

import { CATALOG } from "../../src/ingredients/catalog-data";
import {
  buildIngredientIndex,
  mapIngredientName,
  normalizeIngredientText,
} from "../../src/ingredients/ingredient-mapping";
import { mapRecipeIngredientRows } from "../../src/ingredients/recipe-ingredient-mapping";

const index = buildIngredientIndex(
  CATALOG.map((entry) => ({
    id: entry.key,
    names: [...entry.de, ...entry.en, ...entry.it],
  })),
);
const map = (name: string | null) => mapIngredientName(index, name);

describe("normalizeIngredientText", () => {
  it("folds case, umlauts, and diacritics", () => {
    expect(normalizeIngredientText("Äpfel")).toBe("aepfel");
    expect(normalizeIngredientText("Crème Fraîche")).toBe("creme fraiche");
    expect(normalizeIngredientText("Weiße  Bohnen")).toBe("weisse bohnen");
  });
});

describe("mapIngredientName", () => {
  it.each([
    ["Zwiebel", "onion"],
    ["zwiebeln", "onion"],
    ["Onions", "onion"],
    ["Olivenöl", "olive-oil"],
    ["Olivenoel", "olive-oil"],
    ["Olivenol", "olive-oil"],
    ["Äpfel", "apple"],
    ["Apfel", "apple"],
    ["Mehl", "wheat-flour"],
    ["Crème fraîche", "creme-fraiche"],
    ["Tomatenmark", "tomato-paste"],
    ["tomato paste", "tomato-paste"],
    ["passata", "passata"],
    ["tomatoes", "tomato"],
  ])("maps %s to %s", (name, key) => {
    expect(map(name)).toBe(key);
  });

  it("strips qualifiers the parser left in the name", () => {
    expect(map("gehackte Zwiebeln")).toBe("onion");
    expect(map("frische Petersilie")).toBe("parsley");
    expect(map("large eggs")).toBe("egg");
    expect(map("finely chopped fresh parsley")).toBe("parsley");
    expect(map("ground cinnamon")).toBe("cinnamon");
  });

  it("keeps distinct foods distinct", () => {
    expect(map("tomato")).not.toBe(map("tomato paste"));
    expect(map("tomato")).not.toBe(map("passata"));
    expect(map("chopped tomatoes")).toBe("canned-tomatoes");
    expect(map("ground beef")).toBe("ground-beef");
    expect(map("ground coriander")).toBe("coriander-seed");
    expect(map("Butter")).toBe("butter");
    expect(map("Margarine")).toBe("margarine");
  });

  it("leaves unknown, empty, and ambiguous names unmapped", () => {
    expect(map("Xanthan gum")).toBeNull();
    expect(map("")).toBeNull();
    expect(map(null)).toBeNull();
    expect(map("butter or margarine")).toBeNull();
    // "Paprika" is both the vegetable (DE) and the spice powder (EN).
    expect(map("Paprika")).toBeNull();
    expect(map("rote Paprika")).toBe("bell-pepper");
  });

  it("has no alias (German, English, Italian) claimed by two Ingredients except the known ambiguity", () => {
    const seen = new Map<string, string>();
    const clashes: string[] = [];

    for (const entry of CATALOG) {
      for (const name of [...entry.de, ...entry.en, ...entry.it]) {
        const key = normalizeIngredientText(name);
        const other = seen.get(key);

        if (other && other !== entry.key) {
          clashes.push(`${key}: ${other} / ${entry.key}`);
        }

        seen.set(key, entry.key);
      }
    }

    expect(clashes).toEqual(["paprika: bell-pepper / paprika-powder"]);
  });
});

describe("mapRecipeIngredientRows", () => {
  const catalog = {
    index,
    byId: new Map(),
    resolve: (id: number | string) => id,
  };

  it("maps new and unmapped rows and keeps raw wording", () => {
    const [row] = mapRecipeIngredientRows(
      [{ original: "2 Zwiebeln", name: "Zwiebeln" }],
      [],
      catalog,
    );

    expect(row).toMatchObject({
      original: "2 Zwiebeln",
      name: "Zwiebeln",
      ingredient: "onion",
      ingredientSource: "auto",
    });
  });

  it("keeps a member's choice, including clearing, for unchanged rows", () => {
    const rows = mapRecipeIngredientRows(
      [{ original: "1 Zwiebel", name: "Zwiebel" }],
      [
        {
          original: "1 Zwiebel",
          name: "Zwiebel",
          ingredient: "shallot",
          ingredientSource: "member",
        },
      ],
      catalog,
    );
    const cleared = mapRecipeIngredientRows(
      [{ original: "1 Zwiebel", name: "Zwiebel" }],
      [
        {
          original: "1 Zwiebel",
          name: "Zwiebel",
          ingredient: null,
          ingredientSource: "member",
        },
      ],
      catalog,
    );

    expect(rows[0]).toMatchObject({ ingredient: "shallot", ingredientSource: "member" });
    expect(cleared[0]).toMatchObject({ ingredient: null, ingredientSource: "member" });
  });

  it("remaps a renamed row and ignores a client-claimed auto mapping", () => {
    const [row] = mapRecipeIngredientRows(
      [{ original: "1 Karotte", name: "Karotte", ingredient: "shallot", ingredientSource: "auto" }],
      [{ original: "1 Zwiebel", name: "Zwiebel", ingredient: "onion", ingredientSource: "auto" }],
      catalog,
    );

    expect(row).toMatchObject({ ingredient: "carrot", ingredientSource: "auto" });
  });

  it("rejects a chosen Ingredient that does not exist", () => {
    expect(() =>
      mapRecipeIngredientRows(
        [{ original: "x", name: "x", ingredient: 99, ingredientSource: "member" }],
        [],
        { ...catalog, resolve: () => null },
      ),
    ).toThrow("does not exist");
  });
});
