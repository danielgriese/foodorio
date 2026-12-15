import { describe, expect, it } from "vitest";

import {
  ingredientLines,
  toContentInput,
  toFormState,
} from "../../src/components/recipe-content-model";
import { pastedRows, recipeRows, rowItems } from "../../src/components/recipe-rows";

describe("Recipe editor", () => {
  it("shows a heading once and preserves every group, amount and mapping choice on save", () => {
    const source = {
      title: "Lemon tart",
      ingredients: [
        { heading: "Base", original: "200 g flour", quantity: 200, unit: "g" },
        { heading: "Base", original: "100 g butter" },
        { heading: "Filling", original: "1 lemon" },
      ],
      steps: [
        { heading: "Base", text: "Mix." },
        { heading: "Base", text: "Bake." },
      ],
    };
    const form = toFormState(source, true);
    expect(form.ingredientsText).toHaveLength(5);
    expect(form.stepsText).toHaveLength(3);
    form.ingredientChoices["1 lemon"] = { id: 8, label: "Lemon" };
    expect(ingredientLines(form)).toEqual(["200 g flour", "100 g butter", "1 lemon"]);
    const content = toContentInput(form, source);
    expect(content.ingredients).toMatchObject([
      source.ingredients[0],
      source.ingredients[1],
      { ...source.ingredients[2], ingredient: 8, ingredientSource: "MEMBER" },
    ]);
    expect(content.steps).toEqual(source.steps);
  });

  it("restores ungrouped rows after a named section", () => {
    const items = [
      { heading: "Sauce", text: "Mix" },
      { heading: null, text: "Serve" },
    ];
    expect(rowItems(recipeRows(items))).toEqual(items);
  });

  it("appends pasted groups without counting headings or blank lines as steps", () => {
    const rows = pastedRows("# Sauce\r\n Mix. \n\nSimmer.\n# Finish\nServe.", 9);
    expect(rows.map((row) => row.id)).toEqual([9, 10, 11, 12, 13]);
    expect(rowItems(rows)).toEqual([
      { heading: "Sauce", text: "Mix." },
      { heading: "Sauce", text: "Simmer." },
      { heading: "Finish", text: "Serve." },
    ]);
  });

  it("keeps the plain text entry path for Capture review", () => {
    const form = toFormState({ ingredients: [{ original: "1 lemon" }] });
    expect(form.ingredientsText).toBe("1 lemon");
    form.stepsText = "Slice.\nServe.";
    expect(toContentInput(form, {}).steps).toEqual([
      { heading: null, text: "Slice." },
      { heading: null, text: "Serve." },
    ]);
  });
});
