/**
 * Word-overlap matching of a dish name against page titles and URL slugs.
 * Normalizes case, German umlauts (as slugs write them), and accents, and
 * ignores common stop words. German compounds stay whole.
 */
const STOP_WORDS = new Set([
  "a", "an", "and", "the", "with", "of", "for", "in", "on", "my", "best", "easy", "recipe", "recipes",
  "how", "to", "make", "made", "homemade",
  "und", "mit", "der", "die", "das", "den", "dem", "ein", "eine", "einer", "für", "fuer", "von",
  "vom", "aus", "im", "zum", "zur", "rezept", "rezepte", "einfach", "einfache", "einfacher",
  "schnell", "schnelle", "à", "la", "le", "al", "alla", "di", "e", "con",
]);

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "");
}

export function matchTokens(value: string): string[] {
  return [
    ...new Set(
      normalizeText(value)
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length > 1 && !STOP_WORDS.has(token) && !/^\d+$/.test(token)),
    ),
  ];
}

/** The words of a URL path's last segments ("/de/rezepte/veganer-joghurtkloss"). */
export function slugText(url: string): string {
  try {
    const segments = decodeURIComponent(new URL(url).pathname).split("/").filter(Boolean);
    return segments.slice(-2).join(" ").replace(/[-_]+/g, " ");
  } catch {
    return "";
  }
}

function tokenMatches(dishToken: string, candidate: string[]): number {
  if (candidate.includes(dishToken)) {
    return 1;
  }

  // Plurals, inflection, and compounds: "biscuit"/"biscuits", "kloss"/"joghurtkloss".
  const partial = candidate.some(
    (token) =>
      Math.min(token.length, dishToken.length) >= 4 &&
      (token.includes(dishToken) || dishToken.includes(token)),
  );
  return partial ? 0.75 : 0;
}

/**
 * Share of the dish name's words found in the candidate text, 0–1. Long
 * candidate titles with many extra words lose a little.
 */
export function dishMatchScore(dishName: string, candidateText: string): number {
  const dish = matchTokens(dishName);
  const candidate = matchTokens(candidateText);

  if (dish.length === 0 || candidate.length === 0) {
    return 0;
  }

  const found = dish.reduce((sum, token) => sum + tokenMatches(token, candidate), 0);
  const recall = found / dish.length;
  const extra = Math.max(0, candidate.length - dish.length);

  return Math.max(0, recall - Math.min(0.2, extra * 0.03));
}

/** Ranking threshold: a candidate this good stops further discovery. */
export const CONFIDENT_NAME_MATCH = 0.6;

function coverage(from: string[], to: string[]): number {
  return from.length === 0 ? 0 : from.reduce((sum, token) => sum + tokenMatches(token, to), 0) / from.length;
}

/**
 * Whether a page's Recipe name names the same dish: the check before an
 * automatic pick. Most dish words must be in the name, and most name words
 * in the dish ("Cookies" is not "Seedy Quinoa Breakfast Cookies"; "Orange
 * Ginger Biscotti" is not "Biscotti with Ginger & Chocolate"). A wrong pick
 * is worse than asking the member.
 */
export function isSameDish(dishName: string, recipeName: string): boolean {
  const dish = matchTokens(dishName);
  const name = matchTokens(recipeName);
  return coverage(dish, name) >= 0.75 && coverage(name, dish) >= 0.5;
}
