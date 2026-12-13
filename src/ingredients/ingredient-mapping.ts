/**
 * Deterministic mapping of a Recipe ingredient name to an Ingredient.
 *
 * Only approved Ingredient aliases (and labels) match. Case, umlaut and
 * diacritic variants are folded. Ingredient qualifiers that the parser left
 * in the name ("fresh", "gehackte", "large") are stripped before a second
 * lookup. An unknown or ambiguous name stays unmapped. There is no fuzzy or
 * model-assisted guessing here.
 */
export type IngredientId = number | string;

export type MappableIngredient = {
  id: IngredientId;
  /** Canonical labels and approved aliases, in any language. */
  names: string[];
};

export type IngredientIndex = {
  exact: Map<string, Set<IngredientId>>;
  loose: Map<string, Set<IngredientId>>;
  /** Loose key without spaces: "Vanillin-Zucker" = "Vanillinzucker". */
  compact: Map<string, Set<IngredientId>>;
};

/** Lowercases and folds umlauts (ä -> ae), ß and diacritics; keeps words. */
export function normalizeIngredientText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’`´]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Also treats "ue" and "u" (and ae/a, oe/o) as the same letter. */
function looseKey(normalized: string): string {
  return normalized.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");
}

const QUALIFIER_WORDS = [
  // German
  "frisch", "gehackt", "gewuerfelt", "geschnitten", "gerieben", "geraspelt",
  "gemahlen", "geschaelt", "gekocht", "roh", "tk", "tiefgekuehlt", "gefroren",
  "gross", "klein", "mittelgross", "reif", "bio", "fein", "grob", "weich",
  "kalt", "warm", "lauwarm", "zimmerwarm", "etwas", "ca", "circa", "etwa",
  "optional", "nach", "belieben", "zum", "zur", "bestreuen", "garnieren",
  "servieren", "gewaschen", "entkernt", "halbiert", "geviertelt", "zerdrueckt",
  "gepresst", "gepellt", "geputzt", "abgetropft", "geschmolzen", "gesiebt",
  "frische", "getrocknet", "klassisch", "ungesalzen", "gesalzen", "edelsuess",
  // English
  "fresh", "freshly", "chopped", "finely", "roughly", "coarsely", "diced",
  "sliced", "minced", "grated", "ground", "large", "small", "medium", "big",
  "ripe", "raw", "cooked", "frozen", "thawed", "packed", "heaped", "level",
  "to", "for", "taste", "serving", "serve", "little", "garnish", "the", "a", "an", "of", "some",
  "about", "optional", "boneless", "skinless", "peeled", "pitted", "trimmed",
  "halved", "quartered", "softened", "melted", "beaten", "drained", "rinsed",
  "crushed", "sifted", "organic", "washed", "cold", "warm", "hot", "thinly",
  "thickly", "lightly", "plus", "extra", "more", "good", "quality", "dried",
  "unsalted", "salted", "whole", "store", "bought", "homemade", "full", "fat",
  // Italian (whole words: Italian endings are not the suffixes below)
  "fresco", "fresca", "freschi", "fresche", "tritato", "tritata", "tritati",
  "tritate", "grattugiato", "grattugiata", "grattugiati", "grattugiate",
  "affettato", "affettata", "affettati", "affettate", "macinato", "macinata",
  "macinati", "macinate", "sminuzzato", "sminuzzata", "tagliato", "tagliata",
  "tagliati", "tagliate", "grande", "grandi", "piccolo", "piccola", "piccoli",
  "piccole", "medio", "media", "medi", "medie", "maturo", "matura", "maturi",
  "mature", "intero", "intera", "interi", "intere", "sbucciato", "sbucciata",
  "sbucciati", "sbucciate", "fuso", "fusa", "morbido", "morbida", "ammorbidito",
  "freddo", "fredda", "freddi", "fredde", "tiepido", "tiepida", "biologico",
  "biologica", "facoltativo", "facoltativa", "abbondante", "circa", "qb", "q",
  "b", "quanto", "basta", "piacere",
];

const QUALIFIER_PATTERN = new RegExp(
  `^(?:${QUALIFIER_WORDS.join("|")})(?:e|en|er|es|em|n|s|ed|ly)?$`,
);

function addTo(map: Map<string, Set<IngredientId>>, key: string, id: IngredientId) {
  if (!key) {
    return;
  }

  const ids = map.get(key) ?? new Set<IngredientId>();
  ids.add(id);
  map.set(key, ids);
}

export function buildIngredientIndex(
  ingredients: MappableIngredient[],
): IngredientIndex {
  const index: IngredientIndex = { exact: new Map(), loose: new Map(), compact: new Map() };

  for (const ingredient of ingredients) {
    for (const name of ingredient.names) {
      const normalized = normalizeIngredientText(name);
      addTo(index.exact, normalized, ingredient.id);
      addTo(index.loose, looseKey(normalized), ingredient.id);
      addTo(index.compact, looseKey(normalized).replace(/ /g, ""), ingredient.id);
    }
  }

  return index;
}

function lookup(index: IngredientIndex, normalized: string): IngredientId | null {
  for (const [map, key] of [
    [index.exact, normalized],
    [index.loose, looseKey(normalized)],
    [index.compact, looseKey(normalized).replace(/ /g, "")],
  ] as const) {
    const ids = map.get(key);

    if (ids?.size === 1) {
      return [...ids][0];
    }

    if (ids && ids.size > 1) {
      return null;
    }
  }

  return null;
}

/** Returns the Ingredient id for a name, or null when it stays unmapped. */
export function mapIngredientName(
  index: IngredientIndex,
  name: string | null | undefined,
): IngredientId | null {
  if (!name) {
    return null;
  }

  // "butter or margarine": two foods, so no automatic identity.
  if (/\s(?:or|oder|o|oppure)\s|\/|&|\bund\b|\band\b|\se\s/i.test(name)) {
    const alias = lookup(index, normalizeIngredientText(name));

    if (alias !== null) {
      return alias;
    }

    return null;
  }

  const normalized = normalizeIngredientText(name);
  const direct = lookup(index, normalized);

  if (direct !== null || !normalized) {
    return direct;
  }

  const stripped = normalized
    .split(" ")
    .filter((token) => !QUALIFIER_PATTERN.test(token))
    .join(" ");

  return stripped && stripped !== normalized ? lookup(index, stripped) : null;
}
