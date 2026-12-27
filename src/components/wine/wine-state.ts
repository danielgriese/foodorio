import type { WineCollectionQuery, WineFieldsFragment } from "@/graphql/generated/graphql";
import {
  normalizeWineText,
  WINE_JUDGMENTS,
  WINE_STYLES,
  type WineJudgment,
  type WineStyle,
} from "@/wines/wine-model";

/**
 * What the Wine screens compute from the loaded Wine collection: Bottles in
 * the Cellar, the filters (held in the URL), and the count of each filter
 * option. Pure.
 */

export type Wine = WineFieldsFragment;
export type WineShop = WineCollectionQuery["wineCollection"]["shops"][number];

export type VintageCount = { vintage: number | null; count: number };

/** Bottles in the Cellar per vintage, the newest first, unknown last. */
export function cellarVintages(wine: Wine): VintageCount[] {
  const counts = new Map<number | null, number>();
  for (const bottle of wine.bottles) {
    if (!bottle.takenOutOn) {
      const vintage = bottle.vintage ?? null;
      counts.set(vintage, (counts.get(vintage) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([vintage, count]) => ({ vintage, count }))
    .sort((a, b) => (b.vintage ?? 0) - (a.vintage ?? 0));
}

export function cellarCount(wine: Wine): number {
  return wine.bottles.filter((bottle) => !bottle.takenOutOn).length;
}

/** The newest Wine purchase, at one of `shops` when given. */
export function lastPurchase(wine: Wine, shops: string[] = []) {
  return wine.purchases
    .filter((purchase) => shops.length === 0 || shops.includes(String(purchase.shopId)))
    .reduce<Wine["purchases"][number] | null>(
      (last, next) =>
        !last || (next.purchasedOn ?? "") >= (last.purchasedOn ?? "") ? next : last,
      null,
    );
}

export type WineStock = "inCellar" | "empty";
export type WineSort = "recent" | "producer";
export type WineFilters = {
  text: string;
  stock: WineStock | null;
  judgments: WineJudgment[];
  hideNotForUs: boolean;
  styles: WineStyle[];
  /** Grape keys; the normalized written name of an unmapped Wine grape. */
  grapes: string[];
  countries: string[];
  regions: string[];
  shops: string[];
  sort: WineSort;
};
export type WineListKey = "judgments" | "styles" | "grapes" | "countries" | "regions" | "shops";

export const NO_WINE_FILTERS: Omit<WineFilters, "text" | "sort"> = {
  stock: null,
  judgments: [],
  hideNotForUs: false,
  styles: [],
  grapes: [],
  countries: [],
  regions: [],
  shops: [],
};

const LIST_PARAMS: Record<WineListKey, string> = {
  judgments: "judgment",
  styles: "style",
  grapes: "grape",
  countries: "country",
  regions: "region",
  shops: "shop",
};
const LIST_KEYS = Object.keys(LIST_PARAMS) as WineListKey[];

export function parseWineFilters(params: URLSearchParams): WineFilters {
  const list = (key: WineListKey) => [...new Set(params.getAll(LIST_PARAMS[key]))];
  const known = <Value extends string>(values: string[], allowed: readonly Value[]) =>
    allowed.filter((value) => values.includes(value));
  const stock = params.get("stock");

  return {
    text: params.get("q") ?? "",
    stock: stock === "inCellar" || stock === "empty" ? stock : null,
    judgments: known(list("judgments"), WINE_JUDGMENTS),
    hideNotForUs: params.get("hide") === "notForUs",
    styles: known(list("styles"), WINE_STYLES),
    grapes: list("grapes"),
    countries: list("countries"),
    regions: list("regions"),
    shops: list("shops"),
    sort: params.get("sort") === "producer" ? "producer" : "recent",
  };
}

export function wineHref(path: string, filters: Partial<WineFilters>): string {
  const params = new URLSearchParams();
  if (filters.text) params.set("q", filters.text);
  if (filters.stock) params.set("stock", filters.stock);
  if (filters.hideNotForUs) params.set("hide", "notForUs");
  for (const key of LIST_KEYS) {
    for (const value of filters[key] ?? []) params.append(LIST_PARAMS[key], value);
  }
  if (filters.sort === "producer") params.set("sort", "producer");
  const query = params.toString();

  return query ? `${path}?${query}` : path;
}

export function activeWineFilterCount(filters: WineFilters): number {
  return (
    LIST_KEYS.reduce((sum, key) => sum + filters[key].length, 0) +
    (filters.stock ? 1 : 0) +
    (filters.hideNotForUs ? 1 : 0)
  );
}

type Option = { value: string; label: string };

/** The filter options a Wine carries. Labels of preset values come later. */
export function wineOptions(wine: Wine, key: WineListKey, shops: WineShop[] = []): Option[] {
  const same = (value: string | null | undefined) =>
    value ? [{ value: String(value), label: String(value) }] : [];

  switch (key) {
    case "judgments":
      return same(wine.judgment);
    case "styles":
      return same(wine.style);
    case "countries":
      return same(wine.country);
    case "regions":
      return wine.region ? [{ value: normalizeWineText(wine.region), label: wine.region }] : [];
    case "grapes":
      return wine.grapes.map((grape) => ({
        value: grape.grapeKey ?? normalizeWineText(grape.name),
        label: grape.grapeName ?? grape.name,
      }));
    case "shops":
      return [...new Set(wine.purchases.map((purchase) => purchase.shopId))].flatMap((id) =>
        id ? [{ value: String(id), label: shops.find((shop) => shop.id === id)?.name ?? "" }] : [],
      );
  }
}

function matches(wine: Wine, filters: WineFilters): boolean {
  if (filters.stock && (cellarCount(wine) > 0) !== (filters.stock === "inCellar")) {
    return false;
  }
  if (filters.hideNotForUs && wine.judgment === "notForUs") {
    return false;
  }
  for (const key of LIST_KEYS) {
    const wanted = filters[key] as string[];
    if (
      wanted.length > 0 &&
      !wineOptions(wine, key).some((option) => wanted.includes(option.value))
    ) {
      return false;
    }
  }

  const words = normalizeWineText(filters.text).split(" ").filter(Boolean);
  if (words.length === 0) {
    return true;
  }
  const text = normalizeWineText(
    [
      wine.producer,
      wine.name,
      wine.region,
      wine.appellation,
      ...wine.grapes.flatMap((grape) => [grape.name, grape.grapeName]),
      ...wine.bottles.map((bottle) => bottle.vintage),
      ...wine.notes.flatMap((note) => [note.text, note.place]),
    ].join(" "),
  );
  return words.every((word) => text.includes(word));
}

export function filterWines(wines: Wine[], filters: WineFilters): Wine[] {
  return wines
    .filter((wine) => matches(wine, filters))
    .sort((a, b) =>
      filters.sort === "producer"
        ? a.producer.localeCompare(b.producer) || (a.name ?? "").localeCompare(b.name ?? "")
        : b.createdAt.localeCompare(a.createdAt),
    );
}

/**
 * The options of one filter in the collection, the most used first. The
 * count says how many Wines an option gives under the other filters.
 */
export function wineFacet(
  wines: Wine[],
  shops: WineShop[],
  filters: WineFilters,
  key: WineListKey,
): (Option & { count: number })[] {
  const options = new Map<string, Option & { count: number }>();
  for (const wine of wines) {
    for (const option of wineOptions(wine, key, shops)) {
      if (!options.has(option.value)) options.set(option.value, { ...option, count: 0 });
    }
  }
  for (const wine of filterWines(wines, { ...filters, [key]: [] })) {
    for (const value of new Set(wineOptions(wine, key).map((option) => option.value))) {
      options.get(value)!.count += 1;
    }
  }
  return [...options.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** Favorites bought at the Shop that have no Bottle left: what to buy again. */
export function buyAgainFilters(shopId: number): Partial<WineFilters> {
  return { shops: [String(shopId)], judgments: ["favorite"], stock: "empty" };
}
