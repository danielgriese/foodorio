import type { PayloadRequest } from "payload";

import { payloadRequestLanguage } from "../i18n/member-language";
import type { UiLanguage } from "../i18n/settings";
import type { Recipe } from "../payload-types";
import {
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";
import { loadIngredientCatalog, type IngredientCatalog } from "../ingredients/catalog";
import {
  type FilterIngredient,
  foldText,
  recipeHasIngredient,
  recipeIngredientOptions,
} from "./ingredient-filter";
import {
  courseLabel,
  cuisineLabel,
  DISH_TYPE_LABELS,
  occasionLabel,
  RECIPE_OCCASIONS,
  dishTypesFromIngredientKeys,
  MAIN_INGREDIENT_CATEGORIES,
} from "./recipe-classification";
import { sourcePlatform, type SourcePlatform } from "./source-platform";
import {
  cookSoonFields,
  isMatch,
  loadCookSoonVotes,
  NO_COOK_SOON_VOTES,
  type RecipeCookSoonVotes,
} from "./cook-soon-votes";
import { loadNextPlannedDates } from "./meal-plan";
import { storedToPlanDate } from "./plan-dates";
import { folderIds } from "./recipe-folder-rules";
import { getTryQueueVisit } from "./try-queue-visits";

/**
 * Search and filtering for the Household's Recipe library.
 *
 * One call answers one library screen: the matching Recipes (sorted and
 * optionally limited), the total count, and facet options with counts.
 * Facet counts are disjunctive: each facet counts Recipes that match every
 * other active filter, so a member sees how many results a choice gives.
 *
 * The Household is the boundary: only the active member's Household
 * Recipes are read. The library of one private Household is small, so the
 * module loads it once per call and filters in memory; this keeps search,
 * every facet, and the counts consistent with each other.
 */

export const RECIPE_LIBRARY_VIEWS = [
  "try",
  "all",
  "favorites",
  "cookedRecently",
  "discarded",
] as const;
export type RecipeLibraryView = (typeof RECIPE_LIBRARY_VIEWS)[number];

export const TOTAL_TIME_RANGES = ["le15", "le30", "le45", "le60", "gt60"] as const;
export type TotalTimeRange = (typeof TOTAL_TIME_RANGES)[number];

export const RECIPE_LIBRARY_SORTS = [
  "mostWanted",
  "newest",
  "recentlyCooked",
  "shortestTime",
  "title",
] as const;
export type RecipeLibrarySort = (typeof RECIPE_LIBRARY_SORTS)[number];

/**
 * How several include Ingredients combine. `any` (the default): a Recipe
 * uses at least one, and Recipes that use more come first. `all`: a Recipe
 * uses every one. With one include Ingredient both give the same list.
 */
export const INCLUDE_MODES = ["any", "all"] as const;
export type IncludeMode = (typeof INCLUDE_MODES)[number];

export type RecipeLibraryQuery = {
  view: RecipeLibraryView;
  /** Free text over title, ingredient names, tags and the Source URL. */
  text?: string | null;
  courses?: string[] | null;
  cuisines?: string[] | null;
  /** Occasion presets: weekday, weekend, dinnerParty. */
  occasions?: string[] | null;
  /** Derived dish types such as pasta, see `dishTypesFromIngredientKeys`. */
  dishTypes?: string[] | null;
  /** A Recipe must carry every selected diet. */
  diets?: string[] | null;
  difficulties?: string[] | null;
  totalTime?: TotalTimeRange | null;
  /** Source platform values, see `sourcePlatform`. */
  sources?: string[] | null;
  /** A Recipe must carry every selected tag. */
  tags?: string[] | null;
  /**
   * Included ingredients: catalog Ingredient ids or free text. How they
   * combine is `includeMode`.
   */
  includeIngredients?: string[] | null;
  /**
   * Defaults to `any`: a Recipe uses at least one included ingredient, and
   * Recipes that use more of them come first (before the sort). `all`: a
   * Recipe must contain every included ingredient.
   */
  includeMode?: IncludeMode | null;
  /** A Recipe must contain none of the excluded ingredients. */
  excludeIngredients?: string[] | null;
  hasImage?: boolean | null;
  /** Only Recipes with at least one Cook-soon vote: the Cook-soon list. */
  cookSoon?: boolean | null;
  /**
   * A Recipe folder id: only Recipes in that folder. A Discarded Recipe
   * keeps its folders but shows in a folder only in the Discarded view.
   */
  folder?: number | null;
  /**
   * A calendar date, `YYYY-MM-DD`: only Recipes whose next uncooked Planned
   * Recipe falls on that date, for example today's dinner.
   */
  plannedOn?: string | null;
  /**
   * Defaults to mostWanted for the Try queue and the Cook-soon list,
   * recentlyCooked for the Cooked recently view, else newest.
   */
  sort?: RecipeLibrarySort | null;
};

export type FacetOption = { value: string; label: string; count: number };

export type RecipeLibraryFacets = {
  views: FacetOption[];
  courses: FacetOption[];
  cuisines: FacetOption[];
  occasions: FacetOption[];
  /** Derived from mapped Ingredients: pasta, noodles, rice. */
  dishTypes: FacetOption[];
  /**
   * Mapped meat, fish, and legume Ingredients. Each count is the number of
   * current results that use the Ingredient: with `all` include mode, or
   * no include Ingredient yet, that is exact for adding it.
   */
  mainIngredients: FacetOption[];
  diets: FacetOption[];
  difficulties: FacetOption[];
  totalTimes: FacetOption[];
  sources: FacetOption[];
  tags: FacetOption[];
  ingredients: FacetOption[];
  /** How many Recipes match with an image, under the other filters. */
  withImage: number;
  /** How many Recipes match with a Cook-soon vote, under the other filters. */
  cookSoon: number;
};

export type RecipeLibraryEntry = Omit<
  Recipe,
  "addedBy" | "tryQueueDiscoverySequence"
> & {
  unseen: boolean;
  lastCookedOn: string | null;
  cookingCount: number;
  cookSoonVoters: string[];
  cookSoonVotedByMe: boolean;
  /** The next date the Recipe is planned for and not cooked yet. */
  plannedOn: string | null;
  /** The query's include terms this Recipe uses, in query order. */
  includeTermsUsed: string[];
};

export type RecipeLibrarySearchResult = {
  totalCount: number;
  recipes: RecipeLibraryEntry[];
  facets: RecipeLibraryFacets;
};

const DIET_LABELS: Record<string, string> = {
  vegetarian: "Vegetarian",
  vegan: "Vegan",
  glutenFree: "Gluten-free",
  dairyFree: "Dairy-free",
  lowCarb: "Low-carb",
};
const DIFFICULTY_LABELS: Record<string, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};
const VIEW_LABELS: Record<RecipeLibraryView, string> = {
  try: "Try queue",
  all: "All Recipes",
  favorites: "Favorites",
  cookedRecently: "Cooked recently",
  discarded: "Discarded",
};
const TOTAL_TIME_LABELS: Record<TotalTimeRange, string> = {
  le15: "15 min or less",
  le30: "30 min or less",
  le45: "45 min or less",
  le60: "1 h or less",
  gt60: "Over 1 h",
};
const TAG_OPTION_LIMIT = 24;
const INGREDIENT_OPTION_LIMIT = 60;
const MAIN_INGREDIENT_OPTION_LIMIT = 12;

function inTotalTimeRange(
  minutes: number | null | undefined,
  range: TotalTimeRange,
): boolean {
  if (!minutes) {
    return false;
  }

  return range === "gt60" ? minutes > 60 : minutes <= Number(range.slice(2));
}

function inView(entry: Candidate, view: RecipeLibraryView): boolean {
  const { recipe } = entry;

  switch (view) {
    case "try":
      return recipe.inTryQueue && recipe.judgment !== "discarded";
    case "favorites":
      return recipe.judgment === "favorite";
    case "cookedRecently":
      return entry.cookingCount > 0 && recipe.judgment !== "discarded";
    case "discarded":
      return recipe.judgment === "discarded";
    case "all":
      return recipe.judgment !== "discarded";
  }
}

/** A Recipe plus the derived values the search reads. */
export type Candidate = {
  recipe: Recipe;
  platform: SourcePlatform;
  haystack: string;
  /** Ingredient rows with their resolved catalog Ingredient. */
  ingredients: FilterIngredient[];
  courseKey: string | null;
  cuisineKey: string | null;
  dishTypeKeys: string[];
  tagKeys: string[];
  hasImage: boolean;
  lastCookedOn: string | null;
  /** When the latest Cooking was recorded; orders Cookings on the same day. */
  lastCookingAt?: string | null;
  cookingCount: number;
  /** The Recipe's current Cook-soon votes; absent means none. */
  cookSoon?: RecipeCookSoonVotes;
  /** The ids of the Recipe's Recipe folders; absent means none. */
  folderIds?: number[];
};

type FacetName =
  | "view"
  | "courses"
  | "cuisines"
  | "occasions"
  | "dishTypes"
  | "diets"
  | "difficulties"
  | "totalTime"
  | "sources"
  | "tags"
  | "includeIngredients"
  | "excludeIngredients"
  | "hasImage"
  | "cookSoon";

const keyOf = (value: string | null | undefined) =>
  value && value.trim() ? foldText(value) : null;

/** The catalog label in the interface language of the request. */
function catalogLabel(
  entry: { labelDe?: string | null; labelEn: string },
  language: UiLanguage,
): string {
  return language === "de" ? (entry.labelDe ?? entry.labelEn) : entry.labelEn;
}

function filterIngredients(
  recipe: Recipe,
  catalog: Pick<IngredientCatalog, "resolve" | "byId"> | null,
  language: UiLanguage,
): FilterIngredient[] {
  return (recipe.ingredients ?? []).map(({ name, original, ingredient }) => {
    const resolved =
      catalog && ingredient ? catalog.resolve(relationshipId(ingredient)) : null;
    const entry = resolved === null ? undefined : catalog?.byId.get(String(resolved));

    return {
      name,
      original,
      ingredientId: entry ? String(entry.id) : null,
      ingredientLabel: entry ? catalogLabel(entry, language) : null,
      ingredientKey: entry?.key ?? null,
      ingredientCategory: entry?.category ?? null,
    };
  });
}

type CookingStats = { lastCookedOn: string; lastCookingAt: string; count: number };

function toCandidate(
  recipe: Recipe,
  cookingStats: Map<string, CookingStats>,
  catalog: Pick<IngredientCatalog, "resolve" | "byId"> | null = null,
  cookSoonVotes: Map<string, RecipeCookSoonVotes> = new Map(),
  language: UiLanguage = "en",
): Candidate {
  const source =
    typeof recipe.source === "object" ? recipe.source : undefined;
  const stats = cookingStats.get(String(recipe.id));
  const rows = recipe.ingredients ?? [];
  const ingredients = filterIngredients(recipe, catalog, language);

  return {
    recipe,
    platform: sourcePlatform(source?.normalizedUrl, recipe.publisher, source?.kind),
    ingredients,
    dishTypeKeys: dishTypesFromIngredientKeys(
      ingredients.flatMap(({ ingredientKey }) => ingredientKey ?? []),
    ),
    haystack: foldText(
      [
        recipe.title,
        // The member's translated title (virtual field): search finds both.
        recipe.translatedTitle,
        ...rows.flatMap(({ name, original }) => [name, original]),
        ...(recipe.tags ?? []),
        source?.normalizedUrl,
      ]
        .filter(Boolean)
        .join(" \n "),
    ),
    courseKey: keyOf(recipe.course),
    cuisineKey: keyOf(recipe.cuisine),
    tagKeys: (recipe.tags ?? []).flatMap((tag) => keyOf(tag) ?? []),
    hasImage: Boolean(recipe.image || recipe.imageUrl),
    lastCookedOn: stats?.lastCookedOn ?? null,
    lastCookingAt: stats?.lastCookingAt ?? null,
    cookingCount: stats?.count ?? 0,
    cookSoon: cookSoonVotes.get(String(recipe.id)),
    folderIds: folderIds(recipe.folders),
  };
}

const votesOf = (entry: Candidate) => entry.cookSoon ?? NO_COOK_SOON_VOTES;

function lowerAll(values: string[] | null | undefined): string[] {
  return (values ?? []).flatMap((value) => keyOf(value) ?? []);
}

/** The query's include terms, without blank ones (they filter nothing). */
function includeTerms(query: RecipeLibraryQuery): string[] {
  return (query.includeIngredients ?? []).filter((term) => foldText(term) !== "");
}

/** The include terms of the query that the candidate uses, in query order. */
export function includeTermsUsedBy(
  entry: Candidate,
  query: RecipeLibraryQuery,
): string[] {
  return includeTerms(query).filter((term) =>
    recipeHasIngredient(entry.ingredients, term),
  );
}

/** Whether a candidate passes every filter except the skipped facet. */
function matches(
  entry: Candidate,
  query: RecipeLibraryQuery,
  skip?: FacetName,
): boolean {
  const { recipe } = entry;

  if (skip !== "view" && !inView(entry, query.view)) {
    return false;
  }

  const textTokens = foldText(query.text ?? "").split(/\s+/).filter(Boolean);

  if (!textTokens.every((token) => entry.haystack.includes(token))) {
    return false;
  }

  const courses = lowerAll(query.courses);
  if (
    skip !== "courses" &&
    courses.length > 0 &&
    !(entry.courseKey && courses.includes(entry.courseKey))
  ) {
    return false;
  }

  const cuisines = lowerAll(query.cuisines);
  if (
    skip !== "cuisines" &&
    cuisines.length > 0 &&
    !(entry.cuisineKey && cuisines.includes(entry.cuisineKey))
  ) {
    return false;
  }

  const occasions = query.occasions ?? [];
  if (
    skip !== "occasions" &&
    occasions.length > 0 &&
    !(recipe.occasion && occasions.includes(recipe.occasion))
  ) {
    return false;
  }

  const dishTypes = lowerAll(query.dishTypes);
  if (
    skip !== "dishTypes" &&
    dishTypes.length > 0 &&
    !entry.dishTypeKeys.some((type) => dishTypes.includes(type))
  ) {
    return false;
  }

  if (
    skip !== "diets" &&
    !(query.diets ?? []).every((diet) => (recipe.diets ?? []).includes(diet as never))
  ) {
    return false;
  }

  const difficulties = query.difficulties ?? [];
  if (
    skip !== "difficulties" &&
    difficulties.length > 0 &&
    !(recipe.difficulty && difficulties.includes(recipe.difficulty))
  ) {
    return false;
  }

  if (
    skip !== "totalTime" &&
    query.totalTime &&
    !inTotalTimeRange(recipe.totalTimeMinutes, query.totalTime)
  ) {
    return false;
  }

  const sources = query.sources ?? [];
  if (
    skip !== "sources" &&
    sources.length > 0 &&
    !sources.includes(entry.platform.value)
  ) {
    return false;
  }

  if (
    skip !== "tags" &&
    !lowerAll(query.tags).every((tag) => entry.tagKeys.includes(tag))
  ) {
    return false;
  }

  const { ingredients } = entry;

  const included = includeTerms(query);

  if (
    skip !== "includeIngredients" &&
    included.length > 0 &&
    !(query.includeMode === "all"
      ? included.every((term) => recipeHasIngredient(ingredients, term))
      : included.some((term) => recipeHasIngredient(ingredients, term)))
  ) {
    return false;
  }

  if (
    skip !== "excludeIngredients" &&
    (query.excludeIngredients ?? []).some((term) =>
      recipeHasIngredient(ingredients, term),
    )
  ) {
    return false;
  }

  if (skip !== "hasImage" && query.hasImage && !entry.hasImage) {
    return false;
  }

  if (
    skip !== "cookSoon" &&
    query.cookSoon &&
    votesOf(entry).voters.length === 0
  ) {
    return false;
  }

  if (
    query.folder != null &&
    !(
      (entry.folderIds ?? []).includes(query.folder) &&
      (recipe.judgment !== "discarded" || query.view === "discarded")
    )
  ) {
    return false;
  }

  return true;
}

/**
 * Counts option values over the candidates that pass every filter except
 * `skip`. Options come from the whole library so a selected value never
 * disappears; zero counts mean "no result with the other filters".
 */
function facet(
  library: Candidate[],
  query: RecipeLibraryQuery,
  skip: FacetName | undefined,
  optionsOf: (entry: Candidate) => { value: string; label: string }[],
  { limit, selected = [] }: { limit?: number; selected?: string[] } = {},
): FacetOption[] {
  const options = new Map<string, FacetOption>();

  for (const entry of library) {
    for (const { value, label } of optionsOf(entry)) {
      if (!options.has(value)) {
        options.set(value, { value, label, count: 0 });
      }
    }
  }

  for (const entry of library) {
    if (!matches(entry, query, skip)) {
      continue;
    }

    for (const { value } of new Map(
      optionsOf(entry).map((option) => [option.value, option]),
    ).values()) {
      options.get(value)!.count += 1;
    }
  }

  const sorted = [...options.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  );

  if (!limit || sorted.length <= limit) {
    return sorted;
  }

  const selectedKeys = new Set(selected.map((value) => keyOf(value)));
  return sorted.filter(
    (option, index) => index < limit || selectedKeys.has(option.value),
  );
}

function labelled(
  value: string | null | undefined,
  key: string | null,
): { value: string; label: string }[] {
  return key && value ? [{ value: key, label: value.trim() }] : [];
}

function computeFacets(
  library: Candidate[],
  query: RecipeLibraryQuery,
): RecipeLibraryFacets {
  const views = RECIPE_LIBRARY_VIEWS.map((view) => ({
    value: view,
    label: VIEW_LABELS[view],
    count: library.filter(
      // The folder filter reads the view (Discarded Recipes), so each
      // count asks for its own view.
      (entry) => inView(entry, view) && matches(entry, { ...query, view }, "view"),
    ).length,
  }));
  const timeBase = library.filter((entry) => matches(entry, query, "totalTime"));
  const totalTimes = TOTAL_TIME_RANGES.map((range) => ({
    value: range,
    label: TOTAL_TIME_LABELS[range],
    count: timeBase.filter((entry) =>
      inTotalTimeRange(entry.recipe.totalTimeMinutes, range),
    ).length,
  })).filter(
    (option) =>
      library.some((entry) =>
        inTotalTimeRange(entry.recipe.totalTimeMinutes, option.value),
      ) || option.value === query.totalTime,
  );

  return {
    views,
    courses: facet(library, query, "courses", (entry) =>
      labelled(courseLabel(entry.recipe.course), entry.courseKey),
    ),
    cuisines: facet(library, query, "cuisines", (entry) =>
      labelled(cuisineLabel(entry.recipe.cuisine), entry.cuisineKey),
    ),
    occasions: facet(library, query, "occasions", (entry) =>
      entry.recipe.occasion
        ? [{ value: entry.recipe.occasion, label: occasionLabel(entry.recipe.occasion) ?? entry.recipe.occasion }]
        : [],
    ).sort(
      (a, b) =>
        RECIPE_OCCASIONS.indexOf(a.value as never) - RECIPE_OCCASIONS.indexOf(b.value as never),
    ),
    dishTypes: facet(library, query, "dishTypes", (entry) =>
      entry.dishTypeKeys.map((value) => ({
        value,
        label: DISH_TYPE_LABELS[value as keyof typeof DISH_TYPE_LABELS],
      })),
    ),
    mainIngredients: facet(
      library,
      query,
      undefined,
      (entry) =>
        recipeIngredientOptions(
          entry.ingredients.filter(
            ({ ingredientCategory }) =>
              ingredientCategory && MAIN_INGREDIENT_CATEGORIES.includes(ingredientCategory),
          ),
        ),
      {
        limit: MAIN_INGREDIENT_OPTION_LIMIT,
        selected: query.includeIngredients ?? [],
      },
    ),
    diets: facet(library, query, "diets", (entry) =>
      (entry.recipe.diets ?? []).map((diet) => ({
        value: diet,
        label: DIET_LABELS[diet] ?? diet,
      })),
    ),
    difficulties: facet(library, query, "difficulties", (entry) =>
      entry.recipe.difficulty
        ? [
            {
              value: entry.recipe.difficulty,
              label: DIFFICULTY_LABELS[entry.recipe.difficulty] ?? entry.recipe.difficulty,
            },
          ]
        : [],
    ).sort(
      (a, b) =>
        Object.keys(DIFFICULTY_LABELS).indexOf(a.value) -
        Object.keys(DIFFICULTY_LABELS).indexOf(b.value),
    ),
    totalTimes,
    sources: facet(library, query, "sources", (entry) => [entry.platform]),
    tags: facet(
      library,
      query,
      "tags",
      (entry) =>
        (entry.recipe.tags ?? []).flatMap((tag) => labelled(tag, keyOf(tag))),
      { limit: TAG_OPTION_LIMIT, selected: query.tags ?? [] },
    ),
    ingredients: facet(
      library,
      query,
      "includeIngredients",
      (entry) => recipeIngredientOptions(entry.ingredients),
      {
        limit: INGREDIENT_OPTION_LIMIT,
        selected: [
          ...(query.includeIngredients ?? []),
          ...(query.excludeIngredients ?? []),
        ],
      },
    ),
    withImage: library.filter(
      (entry) => entry.hasImage && matches(entry, query, "hasImage"),
    ).length,
    cookSoon: library.filter(
      (entry) =>
        votesOf(entry).voters.length > 0 && matches(entry, query, "cookSoon"),
    ).length,
  };
}

function compareNullsLast<T>(
  a: T | null | undefined,
  b: T | null | undefined,
  compare: (a: T, b: T) => number,
): number {
  if (a === null || a === undefined) {
    return b === null || b === undefined ? 0 : 1;
  }

  if (b === null || b === undefined) {
    return -1;
  }

  return compare(a, b);
}

function sortCandidates(
  entries: Candidate[],
  sort: RecipeLibrarySort,
): Candidate[] {
  const newest = (a: Candidate, b: Candidate) =>
    b.recipe.createdAt.localeCompare(a.recipe.createdAt);
  const comparators: Record<
    RecipeLibrarySort,
    (a: Candidate, b: Candidate) => number
  > = {
    // Matches, then Recipes with one vote, then the rest. More votes and
    // newer votes come first inside a group.
    mostWanted: (a, b) => {
      const [x, y] = [votesOf(a), votesOf(b)];

      return (
        Number(isMatch(y)) - Number(isMatch(x)) ||
        y.voters.length - x.voters.length ||
        compareNullsLast(x.latestVoteAt, y.latestVoteAt, (p, q) =>
          q.localeCompare(p),
        ) ||
        newest(a, b)
      );
    },
    newest,
    recentlyCooked: (a, b) =>
      compareNullsLast(a.lastCookedOn, b.lastCookedOn, (x, y) =>
        y.localeCompare(x),
      ) ||
      compareNullsLast(a.lastCookingAt ?? null, b.lastCookingAt ?? null, (x, y) =>
        y.localeCompare(x),
      ) ||
      newest(a, b),
    shortestTime: (a, b) =>
      compareNullsLast(
        a.recipe.totalTimeMinutes,
        b.recipe.totalTimeMinutes,
        (x, y) => x - y,
      ) || newest(a, b),
    title: (a, b) =>
      (a.recipe.translatedTitle ?? a.recipe.title).localeCompare(
        b.recipe.translatedTitle ?? b.recipe.title,
        undefined,
        { sensitivity: "base" },
      ),
  };

  return [...entries].sort(comparators[sort]);
}

/**
 * With `any` include mode: Recipes that use more include terms first. The
 * sort is stable, so the member's sort orders each group.
 */
function rankByIncludeTermsUsed(
  sorted: Candidate[],
  query: RecipeLibraryQuery,
): Candidate[] {
  const used = new Map(
    sorted.map((entry) => [entry, includeTermsUsedBy(entry, query).length]),
  );

  return [...sorted].sort((a, b) => used.get(b)! - used.get(a)!);
}

/**
 * Pure search over already loaded candidates. Exposed for tests; product
 * code calls `searchRecipeLibrary`.
 */
export function searchCandidates(
  library: Candidate[],
  query: RecipeLibraryQuery,
  limit?: number | null,
): { totalCount: number; matches: Candidate[]; facets: RecipeLibraryFacets } {
  const matching = library.filter((entry) => matches(entry, query));
  const sort =
    query.sort ??
    (query.cookSoon || query.view === "try"
      ? "mostWanted"
      : query.view === "cookedRecently"
        ? "recentlyCooked"
        : "newest");
  const sorted = sortCandidates(matching, sort);
  const ranked =
    query.includeMode !== "all" && includeTerms(query).length > 1
      ? rankByIncludeTermsUsed(sorted, query)
      : sorted;

  return {
    totalCount: matching.length,
    matches:
      limit === null || limit === undefined ? ranked : ranked.slice(0, limit),
    facets: computeFacets(library, query),
  };
}

async function loadCookingStats(
  req: PayloadRequest,
): Promise<Map<string, CookingStats>> {
  const cookings = await req.payload.find({
    collection: "cookings",
    sort: ["-cookedOn", "-createdAt"],
    pagination: false,
    depth: 0,
    overrideAccess: false,
    req,
  });
  const stats = new Map<string, CookingStats>();

  for (const cooking of cookings.docs) {
    const key = String(relationshipId(cooking.recipe));
    const current = stats.get(key);

    if (current) {
      current.count += 1;
    } else {
      stats.set(key, {
        lastCookedOn: cooking.cookedOn,
        lastCookingAt: cooking.createdAt,
        count: 1,
      });
    }
  }

  return stats;
}

/** Cooking stats for one Recipe, for the Recipe detail. */
export async function recipeCookingStats(
  req: PayloadRequest,
  recipeId: number | string,
): Promise<{ lastCookedOn: string | null; cookingCount: number }> {
  const cookings = await req.payload.find({
    collection: "cookings",
    where: { recipe: { equals: recipeId } },
    sort: "-cookedOn",
    pagination: false,
    depth: 0,
    overrideAccess: false,
    req,
  });

  return {
    lastCookedOn: cookings.docs[0]?.cookedOn ?? null,
    cookingCount: cookings.docs.length,
  };
}

/**
 * A selected Ingredient that no Recipe of the library uses (the voice
 * filter can set one) still gets its catalog label, with count 0, so its
 * chip shows a name and not an id.
 */
function withSelectedIngredientLabels(
  facets: RecipeLibraryFacets,
  query: RecipeLibraryQuery,
  catalog: Pick<IngredientCatalog, "byId">,
  language: UiLanguage,
): RecipeLibraryFacets {
  const known = new Set(facets.ingredients.map((option) => option.value));
  const missing = [...(query.includeIngredients ?? []), ...(query.excludeIngredients ?? [])]
    .filter((term) => !known.has(term) && catalog.byId.has(term))
    .map((term) => ({ value: term, label: catalogLabel(catalog.byId.get(term)!, language), count: 0 }));

  return missing.length > 0
    ? { ...facets, ingredients: [...facets.ingredients, ...missing] }
    : facets;
}

/**
 * Searches the active member's Household Recipe library.
 *
 * - `visitId`: the member's current Try queue visit. When it is given and
 *   the view is the Try queue, Recipes another member added since the
 *   member's previous visit are marked `unseen`. A superseded visit
 *   returns the same Recipes without markers.
 * - `limit`: return at most this many Recipes (0 returns only the count
 *   and facets, for a live "Show N recipes" button).
 */
export async function searchRecipeLibrary(
  req: PayloadRequest,
  query: RecipeLibraryQuery,
  { visitId, limit }: { visitId?: string | null; limit?: number | null } = {},
): Promise<RecipeLibrarySearchResult> {
  await requireActiveHouseholdMembership(req);

  const language = await payloadRequestLanguage(req);
  const [recipes, cookingStats, visit, catalog, cookSoonVotes, plannedDates] =
    await Promise.all([
    req.payload.find({
      collection: "recipes",
      pagination: false,
      depth: 1,
      overrideAccess: false,
      showHiddenFields: true,
      req,
    }),
    loadCookingStats(req),
    query.view === "try" && visitId
      ? getTryQueueVisit(req, visitId)
      : Promise.resolve(undefined),
    loadIngredientCatalog(req.payload, req),
    loadCookSoonVotes(req),
    loadNextPlannedDates(req),
  ]);
  const library = recipes.docs
    .map((recipe) => toCandidate(recipe, cookingStats, catalog, cookSoonVotes, language))
    .filter((entry) => {
      if (!query.plannedOn) {
        return true;
      }
      const planned = plannedDates.get(String(entry.recipe.id));
      return planned !== undefined && storedToPlanDate(planned) === query.plannedOn;
    });
  const result = searchCandidates(library, query, limit);

  return {
    totalCount: result.totalCount,
    facets: withSelectedIngredientLabels(result.facets, query, catalog, language),
    recipes: result.matches.map((entry) => {
      const { addedBy, tryQueueDiscoverySequence, ...loaded } = entry.recipe;
      // GraphQL resolves relationships itself; hand it ids, as depth 0 would.
      const recipe = {
        ...loaded,
        image: loaded.image ? relationshipId(loaded.image) : loaded.image,
        source: relationshipId(loaded.source),
        folders: folderIds(loaded.folders),
      } as Omit<Recipe, "addedBy" | "tryQueueDiscoverySequence">;
      const unseen = Boolean(
        visit &&
          relationshipId(addedBy) !== visit.membershipId &&
          tryQueueDiscoverySequence !== null &&
          tryQueueDiscoverySequence !== undefined &&
          (!visit.unseenAfterSequence ||
            tryQueueDiscoverySequence > visit.unseenAfterSequence),
      );

      return {
        ...recipe,
        unseen,
        lastCookedOn: entry.lastCookedOn,
        cookingCount: entry.cookingCount,
        ...cookSoonFields(entry.cookSoon),
        plannedOn: plannedDates.get(String(entry.recipe.id)) ?? null,
        includeTermsUsed: includeTermsUsedBy(entry, query),
      };
    }),
  };
}
