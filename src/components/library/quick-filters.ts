import type {
  RecipeLibraryFacetsFieldsFragment,
  RecipeTotalTimeRange,
} from "@/graphql/generated/graphql";
import type { EnumGroup } from "../../i18n/enum-labels";
import { CUISINE_GROUPS } from "../../recipes/recipe-classification";

import { type LibraryState, toggleValue } from "./library-state";

type Facets = RecipeLibraryFacetsFieldsFragment;
type Option = { value: string; label: string; count: number };

export type QuickFilterGroup =
  | "course"
  | "occasion"
  | "cuisine"
  | "dishType"
  | "mainIngredient"
  | "diet"
  | "time"
  | "source";

/** One tap filter. `toggle` is the filter state change a tap makes. */
export type QuickFilter = {
  key: string;
  group: QuickFilterGroup;
  label: string;
  /** Recipes the filter gives with the other filters unchanged. */
  count: number;
  active: boolean;
  toggle: Partial<LibraryState>;
};

export const QUICK_FILTER_LIMIT = 10;
const COURSE_LIMIT = 3;
const GROUP_LIMIT = 2;
const GROUP_ORDER: QuickFilterGroup[] = [
  "course",
  "occasion",
  "cuisine",
  "dishType",
  "mainIngredient",
  "diet",
  "time",
  "source",
];
/** The groups of enums.json that hold the labels of the quick filter groups. */
const ENUM_GROUPS: Partial<Record<QuickFilterGroup, EnumGroup>> = {
  course: "course",
  occasion: "occasion",
  cuisine: "cuisine",
  dishType: "dishType",
  diet: "diet",
  source: "sourcePlatform",
};
/**
 * The time ranges the row offers, with their English labels. The interface
 * passes `label` and shows enums.json (group `timeQuick`) instead.
 */
const TIME_LABELS: Record<string, string> = {
  le15: "Under 15 min",
  le30: "Under 30 min",
  le45: "Under 45 min",
  le60: "Under 1 h",
};

/**
 * How the interface shows the labels. Without it the labels are the
 * server's English ones, sorted by the default locale.
 */
export type QuickFilterLabels = {
  /** The label of a preset value in the interface language (`useEnumLabel()`). */
  label?: (group: EnumGroup, value: string, fallback: string) => string;
  /** The interface language, for the A–Z order of the labels. */
  language?: string;
};

const toTotalTime = (value: string) => value.toUpperCase() as RecipeTotalTimeRange;

/** 1 when a filter splits the result in half, 0 when it keeps or drops all. */
function balance(count: number, total: number): number {
  return total > 0 ? (2 * Math.min(count, total - count)) / total : 0;
}

/** Whether a not-yet-active filter narrows the result in a useful way. */
function isUseful(count: number, total: number): boolean {
  return count >= (total >= 8 ? 2 : 1) && count < total;
}

/**
 * Builds the quick filter row from the facet counts of the current result.
 *
 * - Active filters come first, in group order, and stay even when they
 *   match everything.
 * - A facet that already has a selection offers no other values: for
 *   "any of" facets (course, occasion, cuisine, dish type, source, time) another
 *   value would widen the result, not narrow it.
 * - The rest are values that split the result: not all of it, not almost
 *   none. Course values come first, then Occasion values, then the best
 *   splits of every other group (two per group), up to the limit.
 * - A cuisine group such as "Asian" selects all its cuisines in the
 *   filter state, so the filter sheet shows the same cuisines selected.
 * - Preset values show in the interface language through `labels`; free
 *   values (website names, Ingredients) keep the server's label.
 */
export function buildQuickFilters(
  state: LibraryState,
  facets: Facets,
  totalCount: number,
  { label = (_group, _value, fallback) => fallback, language }: QuickFilterLabels = {},
): QuickFilter[] {
  const active: QuickFilter[] = [];
  const candidates: QuickFilter[] = [];

  const addListFacet = (
    group: QuickFilterGroup,
    key: "courses" | "occasions" | "cuisines" | "dishTypes" | "diets" | "sources",
    options: Option[],
    { narrowsWhenActive = false } = {},
  ) => {
    const selected = state[key];
    const enumGroup = ENUM_GROUPS[group];

    for (const option of options) {
      const filter: QuickFilter = {
        key: `${group}:${option.value}`,
        group,
        label: enumGroup ? label(enumGroup, option.value, option.label) : option.label,
        count: option.count,
        active: selected.includes(option.value),
        toggle: { [key]: toggleValue(selected, option.value) },
      };

      if (filter.active) {
        active.push(filter);
      } else if (
        (selected.length === 0 || narrowsWhenActive) &&
        isUseful(option.count, totalCount)
      ) {
        candidates.push(filter);
      }
    }
  };

  addListFacet("course", "courses", facets.courses);
  addListFacet("occasion", "occasions", facets.occasions);
  addListFacet("dishType", "dishTypes", facets.dishTypes);
  addListFacet("diet", "diets", facets.diets);
  addListFacet("source", "sources", facets.sources);

  // Cuisines: groups first, then the cuisines no group covers.
  const cuisineOptions = new Map(
    facets.cuisines.map((option) => [option.value, option]),
  );
  const grouped = new Set<string>();

  for (const group of CUISINE_GROUPS) {
    const members = group.members.flatMap(
      (member) => cuisineOptions.get(member) ?? [],
    );

    if (members.length === 0) {
      continue;
    }

    members.forEach((member) => grouped.add(member.value));

    const values = members.map((member) => member.value);
    const isActive = values.every((value) => state.cuisines.includes(value));
    const count = members.reduce((sum, member) => sum + member.count, 0);
    const filter: QuickFilter = {
      key: `cuisine-group:${group.value}`,
      group: "cuisine",
      label: label("cuisineGroup", group.value, group.label),
      count,
      active: isActive,
      toggle: {
        cuisines: isActive
          ? state.cuisines.filter((value) => !values.includes(value))
          : [...new Set([...state.cuisines, ...values])],
      },
    };

    if (isActive) {
      active.push(filter);
    } else if (state.cuisines.length === 0 && isUseful(count, totalCount)) {
      candidates.push(filter);
    }
  }

  // A fully selected group stands for its members; partly selected members
  // show as their own active filters.
  const groupActive = active.some((filter) => filter.key.startsWith("cuisine-group:"));
  const loose = facets.cuisines.filter(
    (option) =>
      !grouped.has(option.value) || (!groupActive && state.cuisines.includes(option.value)),
  );

  addListFacet("cuisine", "cuisines", loose);

  // A main Ingredient narrows only while it is the first include
  // Ingredient or the member wants Recipes with all of them; in the default
  // include mode a second one widens the list, like another cuisine.
  const mainIngredientNarrows =
    state.includeIngredients.length === 0 || state.includeMode === "ALL";

  for (const option of facets.mainIngredients) {
    const isActive = state.includeIngredients.includes(option.value);
    const filter: QuickFilter = {
      key: `mainIngredient:${option.value}`,
      group: "mainIngredient",
      label: option.label,
      count: option.count,
      active: isActive,
      toggle: {
        includeIngredients: toggleValue(state.includeIngredients, option.value),
      },
    };

    if (isActive) {
      active.push(filter);
    } else if (mainIngredientNarrows && isUseful(option.count, totalCount)) {
      candidates.push(filter);
    }
  }

  // Total time is one range: show the active one, else the best split.
  for (const option of facets.totalTimes) {
    const english = TIME_LABELS[option.value];
    const value = toTotalTime(option.value);

    if (!english) {
      continue;
    }

    const isActive = state.totalTime === value;
    const filter: QuickFilter = {
      key: `time:${option.value}`,
      group: "time",
      label: label("timeQuick", option.value, english),
      count: option.count,
      active: isActive,
      toggle: { totalTime: isActive ? null : value },
    };

    if (isActive) {
      active.push(filter);
    } else if (!state.totalTime && isUseful(option.count, totalCount)) {
      candidates.push(filter);
    }
  }

  const groupRank = (filter: QuickFilter) => GROUP_ORDER.indexOf(filter.group);
  const byBalance = (a: QuickFilter, b: QuickFilter) =>
    balance(b.count, totalCount) - balance(a.count, totalCount) ||
    b.count - a.count ||
    a.label.localeCompare(b.label, language);

  active.sort(
    (a, b) => groupRank(a) - groupRank(b) || a.label.localeCompare(b.label, language),
  );

  const chosen: QuickFilter[] = [];
  const perGroup = new Map<QuickFilterGroup, number>();
  const take = (filter: QuickFilter, limit: number) => {
    if ((perGroup.get(filter.group) ?? 0) >= limit) {
      return;
    }
    perGroup.set(filter.group, (perGroup.get(filter.group) ?? 0) + 1);
    chosen.push(filter);
  };
  const room = () => QUICK_FILTER_LIMIT - active.length - chosen.length;
  const sorted = [...candidates].sort(byBalance);

  for (const filter of sorted.filter((item) => item.group === "course")) {
    if (room() > 0) take(filter, COURSE_LIMIT);
  }
  for (const filter of sorted.filter((item) => item.group === "occasion")) {
    if (room() > 0) take(filter, GROUP_LIMIT);
  }
  // Only the best time range is useful; ranges overlap.
  for (const filter of sorted.filter((item) => item.group !== "course" && item.group !== "occasion")) {
    if (room() > 0) take(filter, filter.group === "time" ? 1 : GROUP_LIMIT);
  }

  // Keep a stable reading order: group order, then best split first.
  chosen.sort((a, b) => groupRank(a) - groupRank(b) || byBalance(a, b));

  return [...active, ...chosen];
}
