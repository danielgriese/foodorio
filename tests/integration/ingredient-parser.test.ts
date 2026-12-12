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
    ["2 geh. TL Gewürzpaste", { quantity: 2, unit: "TL", name: "Gewürzpaste", qualifiers: "gehäuft" }],
    ["1 gehäufter EL Mehl", { quantity: 1, unit: "EL", name: "Mehl", qualifiers: "gehäuft" }],
    ["1 gestr. TL Salz", { quantity: 1, unit: "TL", name: "Salz", qualifiers: "gestrichen" }],
    ["2 gestrichene Teelöffel Backpulver", { quantity: 2, unit: "TL", name: "Backpulver", qualifiers: "gestrichen" }],
    ["1 heaped tsp paprika", { quantity: 1, unit: "tsp", name: "paprika", qualifiers: "heaped" }],
    ["1 level tablespoon sugar", { quantity: 1, unit: "tbsp", name: "sugar", qualifiers: "level" }],
    ["scant 1 cup flour", { quantity: 1, unit: "cup", name: "flour", qualifiers: "scant" }],
    ["2 large cloves garlic, minced", { quantity: 2, unit: "clove", name: "garlic", qualifiers: "large, minced" }],
    ["1 kleine Prise Salz", { quantity: 1, unit: "Prise", name: "Salz", qualifiers: "klein" }],
    ["1 große Zwiebel", { quantity: 1, unit: null, name: "große Zwiebel", qualifiers: null }],
    ["2 large eggs", { quantity: 2, unit: null, name: "large eggs", qualifiers: null }],
    ["6 cloves garlic (minced (~1.5 tbsp))", { quantity: 6, unit: "clove", name: "garlic", qualifiers: "minced (~1.5 tbsp)" }],
    ["30g / 2 tbsp unsalted butter", { quantity: 30, unit: "g", name: "unsalted butter", qualifiers: "2 tbsp" }],
    ["600g/ 1.2lb chicken thigh", { quantity: 600, unit: "g", name: "chicken thigh", qualifiers: "1.2lb" }],
    ["1 Tbsp olive oil ($0.18*)", { quantity: 1, unit: "tbsp", name: "olive oil", qualifiers: null }],
    ["Etwas Butter für die Form", { quantity: null, name: "Butter", qualifiers: "etwas, für die Form" }],
    ["lemon wedges to serve (optional)", { name: "lemon wedges", qualifiers: "to serve, optional" }],
    ["3 Stiele Thymian", { quantity: 3, unit: "Stiel", name: "Thymian" }],
    ["380 g Toastbrot, in Würfeln (3 cm)", { name: "Toastbrot", qualifiers: "in Würfeln, 3 cm" }],
  ])("parses %s", (line, expected) => {
    expect(parseIngredientLine(line)).toMatchObject(expected);
  });

  it("keeps nothing for an empty line", () => {
    expect(parseIngredientLine("  ")).toMatchObject({ name: null, quantity: null });
  });
});
