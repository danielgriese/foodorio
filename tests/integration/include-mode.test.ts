import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";
import { seedIncludeModeLibrary } from "../helpers/include-mode-library";

import {
  EMPTY_FILTERS,
  type LibraryState,
  libraryHref,
  parseLibraryState,
  ranksByIncludeIngredients,
  toQueryInput,
} from "../../src/components/library/library-state";
import { buildQuickFilters } from "../../src/components/library/quick-filters";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import {
  type Candidate,
  type RecipeLibraryQuery,
  searchCandidates,
  searchRecipeLibrary,
} from "../../src/recipes/recipe-library-search";

/**
 * Several include Ingredients: by default a Recipe needs at least one, and
 * Recipes that use more come first; "Must contain all" keeps today's AND.
 */

type Spec = {
  title: string;
  /** Catalog keys of mapped rows, or free-text row names prefixed "text:". */
  uses: string[];
  cuisine?: string;
  minutes?: number;
  inTryQueue?: boolean;
  hasImage?: boolean;
};

let day = 1;

function candidate(spec: Spec): Candidate {
  const id = day;
  const ingredients = spec.uses.map((use) =>
    use.startsWith("text:")
      ? { name: use.slice(5), original: `1 ${use.slice(5)}`, ingredientId: null, ingredientLabel: null }
      : {
          name: use,
          original: use,
          ingredientId: use,
          ingredientLabel: use,
          ingredientKey: use,
          ingredientCategory: use === "chicken" ? "meat" : "vegetable",
        },
  );

  return {
    recipe: {
      id,
      title: spec.title,
      createdAt: new Date(2026, 0, day++).toISOString(),
      inTryQueue: spec.inTryQueue ?? true,
      judgment: "neutral",
      cuisine: spec.cuisine,
      diets: [],
      totalTimeMinutes: spec.minutes,
    },
    platform: { value: "web", label: "Web" },
    haystack: spec.title.toLowerCase(),
    ingredients,
    courseKey: null,
    cuisineKey: spec.cuisine ?? null,
    dishTypeKeys: [],
    tagKeys: [],
    hasImage: spec.hasImage ?? false,
    lastCookedOn: null,
    cookingCount: 0,
  } as unknown as Candidate;
}

// Created in this order: "newest" lists them bottom-up.
const library = [
  candidate({ title: "Kohlrouladen", uses: ["cabbage"], cuisine: "german", minutes: 90 }),
  candidate({ title: "Pad See Ew", uses: ["noodles", "cabbage", "soy"], cuisine: "thai", minutes: 30, hasImage: true }),
  candidate({ title: "Reisnudelsalat", uses: ["noodles", "soy"], cuisine: "vietnamese", minutes: 20 }),
  candidate({ title: "Chana Masala", uses: ["chickpeas"], cuisine: "indian", minutes: 40 }),
  candidate({ title: "Asia-Krautsalat", uses: ["cabbage", "soy", "text:Ingwer"], cuisine: "chinese", minutes: 15 }),
  candidate({ title: "Gebratener Reis", uses: ["soy", "text:Ingwer", "chicken"], cuisine: "chinese", minutes: 25 }),
  candidate({ title: "Yakisoba", uses: ["noodles", "cabbage", "soy", "peanuts"], cuisine: "japanese", minutes: 25 }),
  candidate({ title: "Kohlsuppe", uses: ["cabbage", "noodles", "soy"], cuisine: "german", inTryQueue: false }),
];

const have: RecipeLibraryQuery = {
  view: "all",
  includeIngredients: ["cabbage", "noodles", "soy"],
};
const titles = (query: RecipeLibraryQuery, limit?: number) =>
  searchCandidates(library, query, limit).matches.map(({ recipe }) => recipe.title);

describe("Include Ingredients, default mode: at least one, most used first", () => {
  it("lists Recipes that use any of them, ordered by how many, then by the sort", () => {
    expect(titles(have)).toEqual([
      // All three, newest first.
      "Kohlsuppe",
      "Yakisoba",
      "Pad See Ew",
      // Two.
      "Asia-Krautsalat",
      "Reisnudelsalat",
      // One.
      "Gebratener Reis",
      "Kohlrouladen",
    ]);
    expect(searchCandidates(library, have).totalCount).toBe(7);
  });

  it("keeps the count first and uses an explicit sort as the tie-break", () => {
    expect(titles({ ...have, sort: "shortestTime" })).toEqual([
      "Yakisoba",
      "Pad See Ew",
      "Kohlsuppe",
      "Asia-Krautsalat",
      "Reisnudelsalat",
      "Gebratener Reis",
      "Kohlrouladen",
    ]);
    expect(titles({ ...have, sort: "title" }).slice(0, 3)).toEqual([
      "Kohlsuppe",
      "Pad See Ew",
      "Yakisoba",
    ]);
  });

  it("counts a free-text term the way it filters", () => {
    const query = { ...have, includeIngredients: ["soy", "ingwer"] };

    expect(titles(query)).toEqual([
      "Gebratener Reis",
      "Asia-Krautsalat",
      "Kohlsuppe",
      "Yakisoba",
      "Reisnudelsalat",
      "Pad See Ew",
    ]);
  });

  it("pages through the ranked list; the count covers every Recipe", () => {
    const page = searchCandidates(library, have, 2);

    expect(page.totalCount).toBe(7);
    expect(page.matches.map(({ recipe }) => recipe.title)).toEqual(["Kohlsuppe", "Yakisoba"]);
    expect(searchCandidates(library, have, 0)).toMatchObject({ totalCount: 7, matches: [] });
  });

  it("keeps exclude Ingredients hard", () => {
    expect(titles({ ...have, excludeIngredients: ["peanuts", "chicken"] })).toEqual([
      "Kohlsuppe",
      "Pad See Ew",
      "Asia-Krautsalat",
      "Reisnudelsalat",
      "Kohlrouladen",
    ]);
  });

  it("keeps the other filters hard: view, cuisine, time, photo", () => {
    expect(titles({ ...have, view: "try" })).not.toContain("Kohlsuppe");
    expect(titles({ ...have, cuisines: ["chinese", "german"] })).toEqual([
      "Kohlsuppe",
      "Asia-Krautsalat",
      "Gebratener Reis",
      "Kohlrouladen",
    ]);
    expect(titles({ ...have, totalTime: "le30" })).toEqual([
      "Yakisoba",
      "Pad See Ew",
      "Asia-Krautsalat",
      "Reisnudelsalat",
      "Gebratener Reis",
    ]);
    expect(titles({ ...have, hasImage: true })).toEqual(["Pad See Ew"]);
  });

  it("counts facets over the same Recipes as the list", () => {
    const { facets, totalCount } = searchCandidates(library, have);
    const count = (options: { value: string; count: number }[], value: string) =>
      options.find((option) => option.value === value)?.count;

    expect(count(facets.views, "all")).toBe(totalCount);
    expect(count(facets.views, "try")).toBe(6);
    expect(count(facets.cuisines, "chinese")).toBe(2);
    expect(count(facets.cuisines, "indian")).toBe(0);
    expect(facets.withImage).toBe(1);
    // An Ingredient option counts its Recipes under the other filters.
    expect(count(facets.ingredients, "chickpeas")).toBe(1);
    // A main Ingredient counts the current results that use it.
    expect(count(facets.mainIngredients, "chicken")).toBe(1);
  });

  it("treats one include Ingredient the same in both modes", () => {
    const one = { view: "all" as const, includeIngredients: ["noodles"] };

    expect(titles(one)).toEqual(titles({ ...one, includeMode: "all" }));
    expect(titles(one)).toEqual(["Kohlsuppe", "Yakisoba", "Reisnudelsalat", "Pad See Ew"]);
  });
});

describe("Include Ingredients, must contain all", () => {
  const all: RecipeLibraryQuery = { ...have, includeMode: "all" };

  it("keeps only Recipes that use every one, in the plain sort order", () => {
    expect(titles(all)).toEqual(["Kohlsuppe", "Yakisoba", "Pad See Ew"]);
    expect(titles({ ...all, sort: "shortestTime" })).toEqual(["Yakisoba", "Pad See Ew", "Kohlsuppe"]);
    expect(searchCandidates(library, all).totalCount).toBe(3);
    expect(searchCandidates(library, all, 1).matches).toHaveLength(1);
  });

  it("counts facets over the narrower list", () => {
    const { facets } = searchCandidates(library, all);

    expect(facets.views.find((option) => option.value === "all")?.count).toBe(3);
    expect(facets.cuisines.find((option) => option.value === "chinese")?.count).toBe(0);
  });
});

describe("Include mode in the library URL", () => {
  const base: LibraryState = { ...EMPTY_FILTERS, view: "ALL", text: "", sort: null };
  const three = { ...base, includeIngredients: ["12", "34", "rice"] };

  it("leaves the default out of the URL and round-trips 'must contain all'", () => {
    expect(libraryHref(three)).toBe("/library?inc=12&inc=34&inc=rice");

    const all = { ...three, includeMode: "ALL" as const };
    const href = libraryHref(all);

    expect(href).toBe("/library?inc=12&inc=34&inc=rice&incmode=all");
    expect(parseLibraryState(new URLSearchParams(href.split("?")[1]))).toEqual(all);
    expect(toQueryInput(all)).toMatchObject({ includeMode: "ALL" });
    expect(ranksByIncludeIngredients(all)).toBe(false);
    expect(ranksByIncludeIngredients(three)).toBe(true);
  });

  it("drops the mode with fewer than two include Ingredients", () => {
    const one = { ...base, includeIngredients: ["12"], includeMode: "ALL" as const };

    expect(libraryHref(one)).toBe("/library?inc=12");
    expect(parseLibraryState(new URLSearchParams("inc=12&incmode=all")).includeMode).toBe("ANY");
    expect(toQueryInput(one).includeMode).toBe("ANY");
    expect(parseLibraryState(new URLSearchParams("inc=1&inc=2&incmode=nonsense")).includeMode).toBe(
      "ANY",
    );
  });

  it("resets the mode with Clear all", () => {
    const all: LibraryState = { ...three, includeMode: "ALL" };

    expect({ ...all, ...EMPTY_FILTERS }.includeMode).toBe("ANY");
  });

  it("offers no second main Ingredient as a quick filter in the default mode: it would widen", () => {
    const chicken = { value: "chicken", label: "Chicken", count: 3 };
    const facets = {
      ...searchCandidates(library, { view: "all" }).facets,
      mainIngredients: [chicken, { value: "beef", label: "Beef", count: 2 }],
    };
    const keys = (state: LibraryState) =>
      buildQuickFilters(state, facets, 8)
        .filter((filter) => filter.group === "mainIngredient")
        .map((filter) => [filter.key, filter.active]);
    const withChicken = { ...base, includeIngredients: ["chicken"] };

    expect(keys(base)).toEqual([
      ["mainIngredient:chicken", false],
      ["mainIngredient:beef", false],
    ]);
    expect(keys(withChicken)).toEqual([["mainIngredient:chicken", true]]);
    expect(keys({ ...base, includeIngredients: ["chicken", "rice"], includeMode: "ALL" })).toEqual([
      ["mainIngredient:chicken", true],
      ["mainIngredient:beef", false],
    ]);
  });
});

describe("Include mode through the Household's library", () => {
  let payload: Payload;
  let alex: TypedUser;
  let ids: Awaited<ReturnType<typeof seedIncludeModeLibrary>>;

  beforeAll(async () => {
    await createPostgresTestDatabase("foodorio_include_mode_test");
    process.env.PAYLOAD_SECRET = "include-mode-integration-test-secret";

    const [{ default: config }, { getPayload }] = await Promise.all([
      import("../../src/payload.config"),
      import("payload"),
    ]);

    payload = await getPayload({ config });
    await payload.create({
      collection: "users",
      data: { email: "operator@example.test", password: "operator-test-password" },
    });
    await provisionTrialHousehold(payload, {
      origin: "http://localhost:3000",
      accessKeys: { alex: "trial-access-alex", sam: "trial-access-sam" },
    });
    const login = await payload.login({
      collection: "product-accesses",
      data: { username: "trial-member-alex-access", password: "trial-access-alex" },
    });
    alex = login.user!;
    ids = await seedIncludeModeLibrary(payload, alex);
  });

  afterAll(async () => {
    await payload?.destroy();
  });

  it("ranks the owner's three Ingredients and tells each Recipe which it uses", async () => {
    const { ingredients: ing } = ids;
    const terms = [ing["cabbage"]!, ing["rice-noodles"]!, ing["soy-sauce"]!];
    const result = await searchRecipeLibrary(await createLocalReq({ user: alex }, payload), {
      view: "all",
      includeIngredients: terms,
    });

    expect(result.totalCount).toBe(5);
    expect(result.recipes.map(({ title, includeTermsUsed }) => [title, includeTermsUsed.length])).toEqual([
      ["Pad See Ew", 3],
      ["Reisnudelsalat", 2],
      ["Asia-Krautsalat", 2],
      ["Gebratener Reis", 1],
      ["Kohlrouladen", 1],
    ]);
    expect(result.recipes[1]!.includeTermsUsed).toEqual([ing["rice-noodles"], ing["soy-sauce"]]);

    const all = await searchRecipeLibrary(await createLocalReq({ user: alex }, payload), {
      view: "all",
      includeIngredients: terms,
      includeMode: "all",
    });

    expect(all.recipes.map(({ title }) => title)).toEqual(["Pad See Ew"]);
  });

  it("matches a free-text include term on unmapped rows", async () => {
    const result = await searchRecipeLibrary(await createLocalReq({ user: alex }, payload), {
      view: "all",
      includeIngredients: [ids.ingredients["soy-sauce"]!, "ingwer"],
    });

    expect(result.recipes.map(({ title, includeTermsUsed }) => [title, includeTermsUsed])).toEqual([
      ["Gebratener Reis", [ids.ingredients["soy-sauce"], "ingwer"]],
      ["Asia-Krautsalat", [ids.ingredients["soy-sauce"], "ingwer"]],
      ["Reisnudelsalat", [ids.ingredients["soy-sauce"]]],
      ["Pad See Ew", [ids.ingredients["soy-sauce"]]],
    ]);
  });
});
