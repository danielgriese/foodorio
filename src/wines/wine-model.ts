/**
 * The words and rules of the Wine collection that the server and the client
 * share (CONTEXT.md: Wine, Wine style, Wine judgment, Estimate). Pure.
 */

export const WINE_STYLES = [
  "red",
  "white",
  "rose",
  "sparkling",
  "sweet",
  "fortified",
  "orange",
] as const;
export type WineStyle = (typeof WINE_STYLES)[number];

export const WINE_JUDGMENTS = ["unrated", "notForUs", "good", "favorite"] as const;
export type WineJudgment = (typeof WINE_JUDGMENTS)[number];

/** The Wine fields that can hold an Estimate (inferred or looked up). */
export const WINE_ESTIMATE_FIELDS = [
  "style",
  "grapes",
  "region",
  "country",
  "appellation",
] as const;
export type WineEstimateField = (typeof WINE_ESTIMATE_FIELDS)[number];

/** Wine countries, as ISO 3166 codes. `Intl.DisplayNames` gives the label. */
export const WINE_COUNTRIES = [
  "AR", "AM", "AU", "AT", "BE", "BR", "BG", "CA", "CL", "CN", "HR", "CY", "CZ", "DK", "FR",
  "GE", "DE", "GR", "HU", "IN", "IL", "IT", "JP", "LB", "LU", "MK", "MX", "MD", "ME", "MA",
  "NL", "NZ", "PE", "PL", "PT", "RO", "RS", "SK", "SI", "ZA", "ES", "SE", "CH", "TN", "TR",
  "GB", "US", "UA", "UY",
] as const;
export type WineCountry = (typeof WINE_COUNTRIES)[number];

export function isWineCountry(value: unknown): value is WineCountry {
  return (WINE_COUNTRIES as readonly unknown[]).includes(value);
}

export const FIRST_VINTAGE = 1800;

export function isVintage(value: number, thisYear = new Date().getUTCFullYear()): boolean {
  return Number.isInteger(value) && value >= FIRST_VINTAGE && value <= thisYear;
}

/** Limits of what a member can type. */
export const WINE_LIMITS = {
  text: 120,
  note: 2000,
  url: 500,
  grapes: 20,
  bottles: 240,
  price: 100_000,
} as const;

/** Case, accents, and punctuation do not tell two wine names apart. */
export function normalizeWineText(text: string | null | undefined): string {
  return (text ?? "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** A Wine's identity: its producer and its name, or the absence of a name. */
export function wineIdentity(wine: { producer: string; name?: string | null }): string {
  return `${normalizeWineText(wine.producer)}|${normalizeWineText(wine.name)}`;
}

export function wineTitle(wine: { producer: string; name?: string | null }): string {
  return wine.name ? `${wine.producer} ${wine.name}` : wine.producer;
}

/** Words that say what kind of house a producer is, and small joining words. */
const WEAK_WORDS = new Set(
  (
    "chateau domaine domaines weingut weinhaus winzer winery estate vineyards tenuta tenute " +
    "cantina cantine azienda agricola fattoria podere cascina castello bodega bodegas maison " +
    "cave caves famille clos quinta wine wines vino vin wein " +
    "a al am and d da de dei del della delle der des di die do dos du e el et i il im in l la " +
    "las le les lo los of the und van vom von y zu zum"
  ).split(" "),
);

function strongWords(wine: { producer: string; name?: string | null }): string[] {
  const words = normalizeWineText(wineTitle(wine)).split(" ").filter(Boolean);
  const strong = words.filter((word) => !WEAK_WORDS.has(word));

  return [...new Set(strong.length > 0 ? strong : words)];
}

/** True for equal words, and for long words one typed letter apart. */
function sameWord(a: string, b: string): boolean {
  if (a === b) {
    return true;
  }
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) {
    return false;
  }

  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (
    end < Math.min(a.length, b.length) - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  ) {
    end += 1;
  }
  return Math.max(a.length, b.length) - start - end <= 1;
}

const LIKELY_SAME = 0.55;

/**
 * The Household's Wines that may be the Wine just read, the likeliest first.
 * It compares producer and name together, because a label read can split them
 * differently each time. It only finds what to ask about: a Household member
 * decides whether two Wines are one.
 */
export function likelyWines<W extends { producer: string; name?: string | null }>(
  read: { producer: string; name?: string | null },
  wines: W[],
  limit = 3,
): W[] {
  const words = strongWords(read);

  if (words.length === 0) {
    return [];
  }

  return wines
    .map((wine) => {
      if (wineIdentity(wine) === wineIdentity(read)) {
        return { wine, score: 2 };
      }
      const other = strongWords(wine);
      const shared = words.filter((word) => other.some((next) => sameWord(word, next))).length;
      return { wine, score: (2 * shared) / (words.length + other.length) };
    })
    .filter(({ score }) => score >= LIKELY_SAME)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ wine }) => wine);
}

/** Portrait shape of a Wine image: width to height. */
export const LABEL_ASPECT = 3 / 4;

/**
 * The first crop of a front photo. `box` is the label as the model saw it,
 * `[top, left, bottom, right]` in 0–1000. A box that is out of range or
 * covers too little of the photo is not trusted: the crop then sits in the
 * centre of the photo.
 */
export function labelCrop(
  box: number[] | null | undefined,
  photo: { width: number; height: number },
): { x: number; y: number; width: number; height: number } {
  const [top, left, bottom, right] = box ?? [];
  const trusted =
    box?.length === 4 &&
    box.every((value) => value >= 0 && value <= 1000) &&
    bottom > top &&
    right > left &&
    (bottom - top) * (right - left) >= 0.05 * 1_000_000;
  const area = trusted
    ? {
        centerX: ((left + right) / 2000) * photo.width,
        centerY: ((top + bottom) / 2000) * photo.height,
        width: ((right - left) / 1000) * photo.width * 1.1,
        height: ((bottom - top) / 1000) * photo.height * 1.1,
      }
    : {
        centerX: photo.width / 2,
        centerY: photo.height / 2,
        width: photo.width,
        height: photo.height,
      };
  // Trusted: grow to the shape around the label. Not trusted: fit inside.
  const wanted = trusted
    ? Math.max(area.width, area.height * LABEL_ASPECT)
    : Math.min(area.width, area.height * LABEL_ASPECT);
  const width = Math.min(wanted, photo.width, photo.height * LABEL_ASPECT);
  const height = width / LABEL_ASPECT;
  const clamp = (value: number, max: number) => Math.min(Math.max(0, value), max);

  return {
    x: Math.round(clamp(area.centerX - width / 2, photo.width - width)),
    y: Math.round(clamp(area.centerY - height / 2, photo.height - height)),
    width: Math.floor(width),
    height: Math.floor(height),
  };
}

/** Outside searches for a Wine. Foodorio stores no outside rating or price. */
export function outsideSearches(wine: { producer: string; name?: string | null }) {
  const query = encodeURIComponent(wineTitle(wine));

  return {
    vivino: `https://www.vivino.com/search/wines?q=${query}`,
    wineSearcher: `https://www.wine-searcher.com/find/${query}`,
  };
}
