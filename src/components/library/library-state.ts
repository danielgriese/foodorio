import type {
  RecipeIncludeMode,
  RecipeLibraryQueryInput,
  RecipeLibrarySort,
  RecipeLibraryView,
  RecipeTotalTimeRange,
} from "@/graphql/generated/graphql";
import type { EnumGroup } from "@/i18n/enum-labels";

/**
 * Recipe library screen state, kept in the URL so Back, reload, and
 * sharing a link restore the same view, search, filters, and sort.
 */
export type LibraryState = {
  view: RecipeLibraryView;
  text: string;
  courses: string[];
  cuisines: string[];
  occasions: string[];
  dishTypes: string[];
  diets: string[];
  difficulties: string[];
  totalTime: RecipeTotalTimeRange | null;
  sources: string[];
  tags: string[];
  includeIngredients: string[];
  /**
   * How two or more include Ingredients combine. ANY (default): Recipes
   * that use at least one, those that use more first. ALL: Recipes that
   * use every one.
   */
  includeMode: RecipeIncludeMode;
  excludeIngredients: string[];
  hasImage: boolean;
  /** Only the Cook-soon list: Recipes with at least one Cook-soon vote. */
  cookSoon: boolean;
  /** The active Recipe folder (its id); only one at a time. */
  folder: number | null;
  sort: RecipeLibrarySort | null;
};

export type ListFilterKey =
  | "courses"
  | "cuisines"
  | "occasions"
  | "dishTypes"
  | "diets"
  | "difficulties"
  | "sources"
  | "tags"
  | "includeIngredients"
  | "excludeIngredients";

export const DEFAULT_VIEW: RecipeLibraryView = "ALL";
export const DEFAULT_INCLUDE_MODE: RecipeIncludeMode = "ANY";
/** The URL value of the include mode that is not the default. */
const INCLUDE_ALL_PARAM = "all";

const VIEW_PARAMS: Record<RecipeLibraryView, string> = {
  TRY: "try",
  ALL: "all",
  FAVORITES: "favorites",
  COOKED_RECENTLY: "cooked",
  DISCARDED: "discarded",
};
const SORT_PARAMS: Record<RecipeLibrarySort, string> = {
  MOST_WANTED: "wanted",
  NEWEST: "newest",
  RECENTLY_COOKED: "cooked",
  SHORTEST_TIME: "time",
  TITLE: "title",
};
const TIME_PARAMS: Record<RecipeTotalTimeRange, string> = {
  LE15: "15",
  LE30: "30",
  LE45: "45",
  LE60: "60",
  GT60: "60plus",
};
const LIST_PARAMS: Record<ListFilterKey, string> = {
  courses: "course",
  cuisines: "cuisine",
  occasions: "occasion",
  dishTypes: "dish",
  diets: "diet",
  difficulties: "difficulty",
  sources: "source",
  tags: "tag",
  includeIngredients: "inc",
  excludeIngredients: "exc",
};

/**
 * The group of ./locales/<language>/enums.json that holds the labels of a
 * list filter's preset values. Tags have free values and no group.
 */
export const FACET_ENUM_GROUPS: Partial<Record<ListFilterKey, EnumGroup>> = {
  courses: "course",
  cuisines: "cuisine",
  occasions: "occasion",
  dishTypes: "dishType",
  diets: "diet",
  difficulties: "difficulty",
  sources: "sourcePlatform",
};

/**
 * English names for the voice filter's model prompt (src/recipes/voice-filter.ts).
 * The interface does not read them: it reads enums.json (group `view`).
 */
export const VIEW_LABELS: Record<RecipeLibraryView, string> = {
  TRY: "Try queue",
  ALL: "All Recipes",
  FAVORITES: "Favorites",
  COOKED_RECENTLY: "Cooked recently",
  DISCARDED: "Discarded",
};
export const VIEW_ORDER: RecipeLibraryView[] = [
  "TRY",
  "ALL",
  "FAVORITES",
  "COOKED_RECENTLY",
  "DISCARDED",
];
/** The sort orders as the sort menu lists them. Labels: enums.json, group `sort`. */
export const SORT_ORDER: RecipeLibrarySort[] = [
  "MOST_WANTED",
  "NEWEST",
  "RECENTLY_COOKED",
  "SHORTEST_TIME",
  "TITLE",
];
/**
 * English names for the voice filter's model prompt (src/recipes/voice-filter.ts).
 * The interface does not read them: it reads enums.json (group `time`).
 */
export const TIME_LABELS: Record<RecipeTotalTimeRange, string> = {
  LE15: "≤ 15 min",
  LE30: "≤ 30 min",
  LE45: "≤ 45 min",
  LE60: "≤ 1 h",
  GT60: "> 1 h",
};

/**
 * Whether the include mode matters: with two or more include Ingredients.
 * Only then the interface shows the mode toggle, the URL keeps the mode,
 * and the list ranks Recipes that use more include Ingredients first.
 */
export function includeModeApplies(state: Pick<LibraryState, "includeIngredients">): boolean {
  return state.includeIngredients.length > 1;
}

/** True when the list ranks Recipes that use more include Ingredients first. */
export function ranksByIncludeIngredients(
  state: Pick<LibraryState, "includeIngredients" | "includeMode">,
): boolean {
  return includeModeApplies(state) && state.includeMode === "ANY";
}

/** The view's own default sort, used when the member picks none. */
export function defaultSort(
  view: RecipeLibraryView,
  cookSoon = false,
): RecipeLibrarySort {
  if (cookSoon || view === "TRY") return "MOST_WANTED";
  return view === "COOKED_RECENTLY" ? "RECENTLY_COOKED" : "NEWEST";
}

function reverse<T extends string>(map: Record<T, string>, value: string | null) {
  return (Object.keys(map) as T[]).find((key) => map[key] === value) ?? null;
}

function parseFolder(value: string | null): number | null {
  return value && /^[1-9]\d*$/.test(value) ? Number(value) : null;
}

export function parseLibraryState(params: URLSearchParams): LibraryState {
  const list = (key: ListFilterKey) =>
    params.getAll(LIST_PARAMS[key]).filter(Boolean);
  const includeIngredients = list("includeIngredients");

  return {
    view: reverse(VIEW_PARAMS, params.get("view")) ?? DEFAULT_VIEW,
    text: params.get("q") ?? "",
    courses: list("courses"),
    cuisines: list("cuisines"),
    occasions: list("occasions"),
    dishTypes: list("dishTypes"),
    diets: list("diets"),
    difficulties: list("difficulties"),
    totalTime: reverse(TIME_PARAMS, params.get("time")),
    sources: list("sources"),
    tags: list("tags"),
    includeIngredients,
    includeMode:
      includeIngredients.length > 1 && params.get("incmode") === INCLUDE_ALL_PARAM
        ? "ALL"
        : DEFAULT_INCLUDE_MODE,
    excludeIngredients: list("excludeIngredients"),
    hasImage: params.get("img") === "1",
    cookSoon: params.get("soon") === "1",
    folder: parseFolder(params.get("folder")),
    sort: reverse(SORT_PARAMS, params.get("sort")),
  };
}

export function libraryHref(state: Partial<LibraryState>): string {
  const params = new URLSearchParams();
  const full = { ...EMPTY_FILTERS, view: DEFAULT_VIEW, text: "", sort: null, ...state };

  if (full.view !== DEFAULT_VIEW) params.set("view", VIEW_PARAMS[full.view]);
  if (full.text.trim()) params.set("q", full.text.trim());
  for (const key of Object.keys(LIST_PARAMS) as ListFilterKey[]) {
    for (const value of full[key]) params.append(LIST_PARAMS[key], value);
  }
  if (includeModeApplies(full) && full.includeMode === "ALL") {
    params.set("incmode", INCLUDE_ALL_PARAM);
  }
  if (full.totalTime) params.set("time", TIME_PARAMS[full.totalTime]);
  if (full.hasImage) params.set("img", "1");
  if (full.cookSoon) params.set("soon", "1");
  if (full.folder) params.set("folder", String(full.folder));
  if (full.sort && full.sort !== defaultSort(full.view, full.cookSoon)) {
    params.set("sort", SORT_PARAMS[full.sort]);
  }

  const query = params.toString();
  return query ? `/library?${query}` : "/library";
}

export const EMPTY_FILTERS: Omit<LibraryState, "view" | "text" | "sort"> = {
  courses: [],
  cuisines: [],
  occasions: [],
  dishTypes: [],
  diets: [],
  difficulties: [],
  totalTime: null,
  sources: [],
  tags: [],
  includeIngredients: [],
  includeMode: DEFAULT_INCLUDE_MODE,
  excludeIngredients: [],
  hasImage: false,
  cookSoon: false,
  folder: null,
};

/** Filters only: not the view, search text, or sort. */
export function activeFilterCount(state: LibraryState): number {
  return (
    (Object.keys(LIST_PARAMS) as ListFilterKey[]).reduce(
      (count, key) => count + state[key].length,
      0,
    ) +
    (state.totalTime ? 1 : 0) +
    (state.hasImage ? 1 : 0) +
    (state.folder ? 1 : 0)
  );
}

export function toQueryInput(state: LibraryState): RecipeLibraryQueryInput {
  return {
    view: state.view,
    text: state.text.trim() || null,
    courses: state.courses,
    cuisines: state.cuisines,
    occasions: state.occasions,
    dishTypes: state.dishTypes,
    diets: state.diets,
    difficulties: state.difficulties,
    totalTime: state.totalTime,
    sources: state.sources,
    tags: state.tags,
    includeIngredients: state.includeIngredients,
    includeMode: includeModeApplies(state) ? state.includeMode : DEFAULT_INCLUDE_MODE,
    excludeIngredients: state.excludeIngredients,
    hasImage: state.hasImage || null,
    cookSoon: state.cookSoon || null,
    folder: state.folder,
    sort: state.sort,
  };
}

export function toggleValue(values: string[], value: string): string[] {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}
