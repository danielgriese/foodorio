import { describe, expect, it } from "vitest";

import { parseIngredientLine } from "../../src/recipes/ingredient-parser";

describe("parseIngredientLine", () => {
  it.each([
    ["200 g Mehl", { quantity: 200, unit: "g", name: "Mehl", qualifiers: null }],
    ["200g Mehl (Type 405)", { quantity: 200, unit: "g", name: "Mehl", qualifiers: "Type 405" }],
    ["1 EL Olivenöl", { quantity: 1, unit: "EL", name: "Olivenöl", qualifiers: null }],
    ["2 cloves garlic, minced", { quantity: 2, unit: "clove", name: "garlic", qualifiers: "minced" }],
    ["½ Bund Petersilie", { quantity: 0.5, unit: "Bund", name: "Petersilie", qualifiers: null }],
    ["1 1/2 cups flour", { quantity: 1.5, unit: "cup", name: "flour", qualifiers: null }],
    ["1½ cups of sugar", { quantity: 1.5, unit: "cup", name: "sugar", qualifiers: null }],
    ["0,5 l Milch", { quantity: 0.5, unit: "l", name: "Milch", qualifiers: null }],
    ["2 Eier", { quantity: 2, unit: null, name: "Eier", qualifiers: null }],
    ["1 Lauchstange", { quantity: 1, unit: null, name: "Lauchstange", qualifiers: null }],
    ["2-3 Tomaten", { quantity: 2, quantityMax: 3, unit: null, name: "Tomaten" }],
    ["1 (14 oz) can diced tomatoes", { quantity: 1, unit: "can", name: "diced tomatoes", qualifiers: "14 oz" }],
    ["1 Prise Salz", { quantity: 1, unit: "Prise", name: "Salz" }],
    ["Prise Salz", { quantity: null, unit: "Prise", name: "Salz" }],
    ["Salz und Pfeffer", { quantity: null, unit: null, name: "Salz und Pfeffer" }],
    ["3 Knoblauchzehen, gehackt", { quantity: 3, unit: null, name: "Knoblauchzehen", qualifiers: "gehackt" }],
    ["1 TL Zucker, optional", { quantity: 1, unit: "TL", name: "Zucker", qualifiers: "optional" }],
  ])("parses %s", (line, expected) => {
    expect(parseIngredientLine(line)).toMatchObject(expected);
  });

  it("keeps nothing for an empty line", () => {
    expect(parseIngredientLine("  ")).toMatchObject({ name: null, quantity: null });
  });
});
