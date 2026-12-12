import { describe, expect, it } from "vitest";

import { EMPTY_FILTERS, type LibraryState } from "../../src/components/library/library-state";
import { buildQuickFilters } from "../../src/components/library/quick-filters";
import {
  CUISINE_GROUPS,
  dishTypesFromIngredientKeys,
} from "../../src/recipes/recipe-classification";
import {
  type Candidate,
  searchCandidates,
  type RecipeLibraryQuery,
} from "../../src/recipes/recipe-library-search";

type Spec = {
  course?: string;
  cuisine?: string;
  occasion?: string;
  diets?: string[];
  minutes?: number;
  /** [key, category, label] of mapped catalog Ingredients. */
  mapped?: [string, string, string][];
  inTryQueue?: boolean;
};

let nextId = 1;

function candidate(spec: Spec): Candidate {
  const id = nextId++;
  const ingredients = (spec.mapped ?? []).map(([key, category, label]) => ({
    name: label,
    original: label,
    ingredientId: key,
    ingredientLabel: label,
    ingredientKey: key,
    ingredientCategory: category,
  }));

  return {
    recipe: {
      id,
      title: `Recipe ${id}`,
      createdAt: new Date(2026, 0, id).toISOString(),
      inTryQueue: spec.inTryQueue ?? true,
      judgment: "none",
      course: spec.course,
      cuisine: spec.cuisine,
      occasion: spec.occasion,
      diets: spec.diets ?? [],
      totalTimeMinutes: spec.minutes,
    },
    platform: { value: "web", label: "Web" },
    haystack: `recipe ${id}`,
    ingredients,
    courseKey: spec.course ?? null,
    cuisineKey: spec.cuisine ?? null,
    dishTypeKeys: dishTypesFromIngredientKeys(
      ingredients.map((row) => row.ingredientKey),
    ),
    tagKeys: [],
    hasImage: false,
    lastCookedOn: null,
    cookingCount: 0,
  } as unknown as Candidate;
}

const pasta: [string, string, string][] = [["spaghetti", "grain", "Spaghetti"]];
const chicken: [string, string, string][] = [["chicken", "meat", "Chicken"]];
const salt: [string, string, string][] = [["salt", "spice", "Salt"]];

const library = [
  candidate({ course: "main", cuisine: "italian", mapped: [...pasta, ...salt], minutes: 25, occasion: "weekday" }),
  candidate({ course: "main", cuisine: "italian", mapped: pasta, minutes: 40, diets: ["vegetarian"], occasion: "weekday" }),
  candidate({ course: "main", cuisine: "thai", mapped: chicken, minutes: 25 }),
  candidate({ course: "main", cuisine: "chinese", mapped: [...chicken, ...salt], minutes: 70, occasion: "weekend" }),
  candidate({ course: "dessert", cuisine: "french", mapped: salt, minutes: 20, diets: ["vegetarian"] }),
  candidate({ course: "salad", cuisine: "greek", mapped: salt, minutes: 10, diets: ["vegetarian", "vegan"] }),
  candidate({ course: "main", cuisine: "japanese", minutes: 30 }),
  candidate({ course: "main", cuisine: "german", mapped: pasta, minutes: 45, occasion: "weekend" }),
  candidate({ inTryQueue: false, course: "main", cuisine: "thai" }),
];

const baseQuery: RecipeLibraryQuery = { view: "try" };
const baseState: LibraryState = {
  ...EMPTY_FILTERS,
  view: "TRY",
  text: "",
  sort: null,
};

function search(query: RecipeLibraryQuery) {
  return searchCandidates(library, query);
}

describe("dish types", () => {
  it("derive from mapped Ingredient keys", () => {
    expect(dishTypesFromIngredientKeys(["spaghetti", "salt"])).toEqual(["pasta"]);
    expect(dishTypesFromIngredientKeys(["rice-noodles", "rice"])).toEqual(["noodles", "rice"]);
    expect(dishTypesFromIngredientKeys(["salt"])).toEqual([]);
  });

  it("filter the Recipe library and count disjunctively", () => {
    const result = search({ ...baseQuery, dishTypes: ["pasta"] });

    expect(result.totalCount).toBe(3);
    expect(result.facets.dishTypes).toEqual([{ value: "pasta", label: "Pasta", count: 3 }]);
    expect(search(baseQuery).facets.dishTypes[0]).toMatchObject({ value: "pasta", count: 3 });
  });
});

describe("main Ingredients facet", () => {
  it("lists meat, fish, and legume Ingredients with exact narrowing counts", () => {
    const facets = search(baseQuery).facets;

    expect(facets.mainIngredients.map(({ label, count }) => [label, count])).toEqual([
      ["Chicken", 2],
    ]);

    const narrowed = search({ ...baseQuery, courses: ["main"], cuisines: ["thai"] }).facets;
    expect(narrowed.mainIngredients[0]).toMatchObject({ label: "Chicken", count: 1 });
  });
});

describe("quick filters", () => {
  const filters = (state: Partial<LibraryState> = {}) => {
    const query = { ...baseQuery, ...state } as unknown as RecipeLibraryQuery;
    const result = search({
      ...query,
      totalTime: state.totalTime ? (state.totalTime.toLowerCase() as never) : null,
      view: "try",
    });
    return buildQuickFilters({ ...baseState, ...state }, result.facets, result.totalCount);
  };

  it("lists course values first, then the best splits of the other groups", () => {
    const list = filters();
    const groups = list.map((filter) => filter.group);

    expect(list[0]).toMatchObject({ label: "Main", group: "course" });
    expect(groups.indexOf("course")).toBe(0);
    expect(list.length).toBeLessThanOrEqual(10);
    expect(list.map((filter) => filter.label)).toEqual(
      expect.arrayContaining(["Main", "Asian", "Pasta", "Chicken", "Vegetarian"]),
    );
  });

  it("places Occasion right after course and filters by it", () => {
    const list = filters();
    const groups = list.map((filter) => filter.group);
    const weekday = list.find((filter) => filter.key === "occasion:weekday");

    expect(weekday).toMatchObject({ label: "Weekday", count: 2 });
    expect(groups.indexOf("occasion")).toBe(groups.lastIndexOf("course") + 1);
    expect(search({ ...baseQuery, occasions: ["weekend"] }).totalCount).toBe(2);
    expect(search(baseQuery).facets.occasions.map((option) => option.value)).toEqual([
      "weekday",
      "weekend",
    ]);
  });

  it("skips values that match everything or almost nothing", () => {
    const labels = filters().map((filter) => filter.label);

    // Only one Recipe is a Salad: too few matches in a Try queue of 8.
    expect(labels).not.toContain("Salad");
  });

  it("groups Asian cuisines and counts them together", () => {
    const asian = filters().find((filter) => filter.label === "Asian");

    expect(asian?.count).toBe(3);
    expect(asian?.toggle.cuisines).toEqual(
      expect.arrayContaining(["thai", "chinese", "japanese"]),
    );
    expect(CUISINE_GROUPS[0].members).toContain("indian");
  });

  it("shows active filters first and offers no widening values", () => {
    const list = filters({ courses: ["main"] });

    expect(list[0]).toMatchObject({ label: "Main", active: true });
    expect(list.filter((filter) => filter.group === "course")).toHaveLength(1);
  });

  it("toggles through the same filter state the sheet uses", () => {
    const asian = filters().find((filter) => filter.label === "Asian")!;
    const on = { ...baseState, ...asian.toggle };
    const result = search({ view: "try", cuisines: on.cuisines });
    const again = buildQuickFilters(on, result.facets, result.totalCount);
    const active = again.find((filter) => filter.label === "Asian")!;

    expect(active.active).toBe(true);
    expect({ ...on, ...active.toggle }.cuisines).toEqual([]);
    // Members of a selected group stay behind the group chip.
    expect(again.filter((filter) => filter.key === "cuisine:thai")).toEqual([]);
  });
});
