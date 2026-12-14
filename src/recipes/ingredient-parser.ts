/**
 * Parses one German, English, or Italian ingredient line into quantity, unit, name,
 * and qualifiers. The caller always keeps the original wording; a line that
 * cannot be parsed returns nulls rather than a guess.
 */
export type ParsedIngredient = {
  quantity: number | null;
  quantityMax: number | null;
  unit: string | null;
  name: string | null;
  qualifiers: string | null;
};

const UNICODE_FRACTIONS: Record<string, number> = {
  "½": 1 / 2,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "¼": 1 / 4,
  "¾": 3 / 4,
  "⅕": 1 / 5,
  "⅖": 2 / 5,
  "⅗": 3 / 5,
  "⅘": 4 / 5,
  "⅙": 1 / 6,
  "⅚": 5 / 6,
  "⅛": 1 / 8,
  "⅜": 3 / 8,
  "⅝": 5 / 8,
  "⅞": 7 / 8,
};

/** Canonical unit label keyed by every accepted spelling (lowercase). */
const UNIT_ALIASES: Record<string, string> = {};

function addUnit(canonical: string, ...aliases: string[]) {
  for (const alias of [canonical, ...aliases]) {
    UNIT_ALIASES[alias.toLowerCase()] = canonical;
  }
}

// Metric and German kitchen units.
addUnit("g", "gr", "gr.", "gramm", "gram", "grams", "gramme", "grammi", "grammo");
addUnit("kg", "kilo", "kilogramm", "kilogram", "kilograms", "chilogrammi", "chilogrammo");
addUnit("mg", "milligramm", "milligram", "milligrams");
addUnit("ml", "milliliter", "millilitre", "milliliters", "millilitres", "millilitri", "millilitro");
addUnit("cl", "zentiliter", "centiliter", "centilitre");
addUnit("dl", "deziliter", "deciliter", "decilitre");
addUnit("l", "liter", "litre", "liters", "litres", "ltr", "litro", "litri");
addUnit("EL", "el.", "essl.", "esslöffel", "eßlöffel");
addUnit("TL", "tl.", "teel.", "teelöffel");
addUnit("Prise", "prisen", "prise(n)");
addUnit("Msp.", "msp", "messerspitze", "messerspitzen");
addUnit("Bund", "bd.", "bünde");
addUnit("Stück", "stk", "stk.", "st.", "stück(e)", "stücke");
addUnit("Zehe", "zehen", "zehe(n)");
addUnit("Dose", "dosen", "dose(n)");
addUnit("Pck.", "pck", "päckchen", "packung", "packungen", "pkt.", "pkg.");
addUnit("Becher");
addUnit("Tasse", "tassen");
addUnit("Scheibe", "scheiben", "scheibe(n)");
addUnit("Zweig", "zweige", "zweig(e)");
addUnit("Stiel", "stiele", "stiel(e)", "stängel", "stängel(n)");
addUnit("Handvoll", "hand voll");
addUnit("Glas", "gläser");
addUnit("Blatt", "blätter", "blatt(er)");
addUnit("Würfel");
addUnit("Stange", "stangen", "stange(n)");
addUnit("Spritzer");
addUnit("Schuss");
addUnit("Tropfen");
addUnit("Kopf", "köpfe");
addUnit("Knolle", "knollen");
addUnit("Flasche", "flaschen");
addUnit("Tafel", "tafeln");
// English units.
addUnit("cup", "cups", "c.", "cupful", "cupfuls");
addUnit("tbsp", "tbsp.", "tbs", "tbs.", "tablespoon", "tablespoons", "tblsp", "tablespoonful", "tablespoonfuls");
addUnit("tsp", "tsp.", "teaspoon", "teaspoons", "teaspoonful", "teaspoonfuls");
addUnit("oz", "oz.", "ounce", "ounces");
addUnit("fl oz", "fl. oz.", "fl oz.", "fluid ounce", "fluid ounces");
addUnit("lb", "lb.", "lbs", "lbs.", "pound", "pounds");
addUnit("pinch", "pinches");
addUnit("dash", "dashes");
addUnit("clove", "cloves");
addUnit("can", "cans", "tin", "tins");
addUnit("package", "packages", "pkg", "packet", "packets");
addUnit("bunch", "bunches");
addUnit("sprig", "sprigs");
addUnit("slice", "slices");
addUnit("stick", "sticks");
addUnit("handful", "handfuls");
addUnit("pint", "pints", "pt");
addUnit("quart", "quarts", "qt");
addUnit("gallon", "gallons");
addUnit("piece", "pieces");
addUnit("head", "heads");
addUnit("stalk", "stalks");
addUnit("jar", "jars");
addUnit("bottle", "bottles");
// Italian units.
addUnit("cucchiaio", "cucchiai");
addUnit("cucchiaino", "cucchiaini");
addUnit("spicchio", "spicchi");
addUnit("bicchiere", "bicchieri");
addUnit("pizzico", "pizzichi");
addUnit("tazza", "tazze", "tazzina", "tazzine");
addUnit("mazzetto", "mazzetti", "mazzo", "mazzi");
addUnit("rametto", "rametti");
addUnit("ciuffo", "ciuffi");
addUnit("foglia", "foglie");
addUnit("fetta", "fette", "fettina", "fettine");
addUnit("scatola", "scatole", "lattina", "lattine");
addUnit("barattolo", "barattoli", "vasetto", "vasetti");
addUnit("bustina", "bustine");
addUnit("confezione", "confezioni");
addUnit("manciata", "manciate");
addUnit("goccio", "gocci", "goccia", "gocce");
addUnit("pezzo", "pezzi");
addUnit("cubetto", "cubetti");

const UNIT_PATTERN = Object.keys(UNIT_ALIASES)
  .sort((a, b) => b.length - a.length)
  .map((alias) => alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

const NUMBER = String.raw`\d+(?:[.,]\d+)?`;
const FRACTION_CHARS = Object.keys(UNICODE_FRACTIONS).join("");
/** "1 1/2", "1½", "1/2", "½", "1,5", "1.5", "2" */
const AMOUNT = String.raw`(?:\d+\s+\d+\s*\/\s*\d+|\d+\s*[${FRACTION_CHARS}]|\d+\s*\/\s*\d+|[${FRACTION_CHARS}]|${NUMBER})`;
const RANGE_SEPARATOR = String.raw`\s*(?:-|–|—|bis|to|or|oder)\s*`;

const LEADING_QUANTITY = new RegExp(
  String.raw`^(?<amount>${AMOUNT})(?:${RANGE_SEPARATOR}(?<amountMax>${AMOUNT}))?\s*`,
  "iu",
);
const LEADING_UNIT = new RegExp(
  String.raw`^(?<unit>${UNIT_PATTERN})(?=$|[\s,.;:)(/]|\d)\.?\s*`,
  "iu",
);
/** "600g / 1.2 lb chicken": a second measure after a slash. */
const ALTERNATIVE_MEASURE = new RegExp(
  String.raw`^\/\s*(?<measure>${AMOUNT}\s*(?:(?:${UNIT_PATTERN})(?=$|[\s,.;:)(])\.?)?)\s*`,
  "iu",
);
/** Vague amounts in front of the name: "etwas Butter", "a little oil". */
const LEADING_VAGUE_AMOUNT =
  /^(?<vague>etwas|ein wenig|wenig|ein paar|einige|reichlich|evtl\.|ggf\.|some|a little|a bit of|a few|a couple of|a splash of|a drizzle of)\s+/iu;
/** What an ingredient is for: "Mehl für die Arbeitsfläche", "lemon wedges to serve". */
const TRAILING_PURPOSE =
  /\s+(?<purpose>(?:für|zum|zur|nach)\s+(?:die|den|das|dem|Belieben|Geschmack|\p{L}+en\b|\p{L}+n\b).*|to (?:serve|taste|garnish|decorate)\b.*|for (?:dusting|frying|greasing|serving|garnish(?:ing)?|decorating|brushing|drizzling|sprinkling|topping|the \p{L}+)\b.*|plus (?:extra|more|a little)\b.*|q\.\s?b\.?|qb|quanto basta\b.*|a piacere\b.*|per (?:servire|guarnire|decorare|spolverare|ungere)\b.*)$/iu;
/** Price notes some blogs add: "($0.18*)", "$2.57**". */
const PRICE_NOTE = /^\$\d+(?:\.\d+)?\**$/;

/**
 * Words that describe the measure ("geh. TL", "heaped tsp", "large clove").
 * They sit between the quantity and the unit and become a qualifier.
 */
const UNIT_MODIFIERS: Record<string, string> = {};

function addModifier(canonical: string, ...aliases: string[]) {
  for (const alias of [canonical, ...aliases]) {
    UNIT_MODIFIERS[alias.toLowerCase()] = canonical;
  }
}

addModifier("gehäuft", "geh.", "geh", "gehäufte", "gehäufter", "gehäuftes", "gehäuften", "gehaeuft");
addModifier("gestrichen", "gestr.", "gestr", "gestrichene", "gestrichener", "gestrichenes", "gestrichenen");
addModifier("heaped", "heaping");
addModifier("level");
addModifier("scant");
addModifier("rounded");
addModifier("large", "big");
addModifier("medium", "medium-sized");
addModifier("small");
addModifier("groß", "große", "großer", "großes", "großen");
addModifier("mittelgroß", "mittelgroße", "mittelgroßer", "mittelgroßes", "mittelgroßen");
addModifier("klein", "kleine", "kleiner", "kleines", "kleinen");
addModifier("raso", "rasi", "rasa", "rase");
addModifier("colmo", "colmi", "colma", "colme");
addModifier("abbondante", "abbondanti");

const MODIFIER_PATTERN = Object.keys(UNIT_MODIFIERS)
  .sort((a, b) => b.length - a.length)
  .map((alias) => alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");
const LEADING_MODIFIER = new RegExp(
  String.raw`^(?<modifier>${MODIFIER_PATTERN})(?=\s)\s+`,
  "iu",
);

/** Takes up to two measure modifiers off the front of the text. */
function takeModifiers(text: string): { modifiers: string[]; rest: string } {
  const modifiers: string[] = [];
  let rest = text;

  for (let index = 0; index < 2; index += 1) {
    const match = rest.match(LEADING_MODIFIER);
    if (!match?.groups) {
      break;
    }
    modifiers.push(UNIT_MODIFIERS[match.groups.modifier.toLowerCase()]);
    rest = rest.slice(match[0].length);
  }

  return { modifiers, rest };
}

const QUANTITYLESS_UNITS = new Set([
  "Prise",
  "Msp.",
  "Schuss",
  "Spritzer",
  "Handvoll",
  "pinch",
  "dash",
  "handful",
  "pizzico",
  "manciata",
  "goccio",
]);

/** Italian "un cucchiaio", "mezzo bicchiere": a word for the quantity before a unit. */
const ITALIAN_AMOUNT_WORDS: Record<string, number> = {
  un: 1,
  uno: 1,
  una: 1,
  mezzo: 0.5,
  mezza: 0.5,
};
const LEADING_AMOUNT_WORD = /^(?<word>un|uno|una|mezzo|mezza)\s+/iu;

function parseAmount(value: string): number | null {
  const text = value.replace(/\s+/g, " ").trim();
  const mixedFraction = text.match(/^(\d+) (\d+)\s*\/\s*(\d+)$/);

  if (mixedFraction) {
    const [, whole, numerator, denominator] = mixedFraction;
    return Number(denominator) === 0
      ? null
      : Number(whole) + Number(numerator) / Number(denominator);
  }

  const unicodeMixed = text.match(
    new RegExp(`^(\\d+)\\s*([${FRACTION_CHARS}])$`, "u"),
  );

  if (unicodeMixed) {
    return Number(unicodeMixed[1]) + UNICODE_FRACTIONS[unicodeMixed[2]];
  }

  const fraction = text.match(/^(\d+)\s*\/\s*(\d+)$/);

  if (fraction) {
    return Number(fraction[2]) === 0
      ? null
      : Number(fraction[1]) / Number(fraction[2]);
  }

  if (UNICODE_FRACTIONS[text] !== undefined) {
    return UNICODE_FRACTIONS[text];
  }

  const number = Number(text.replace(",", "."));
  return Number.isFinite(number) ? number : null;
}

function roundQuantity(value: number | null): number | null {
  return value === null ? null : Math.round(value * 1000) / 1000;
}

/**
 * Moves top-level parentheses (nested ones stay inside their note) and
 * everything after the first top-level comma into qualifiers, in reading
 * order. An unbalanced bracket is dropped from the name.
 */
function splitQualifiers(text: string): { name: string; qualifiers: string[] } {
  const notes: { at: number; text: string }[] = [];
  let outside = "";
  let depth = 0;
  let noteStart = 0;
  let note = "";

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (char === "(") {
      if (depth === 0) {
        noteStart = outside.length;
        note = "";
        outside += " ";
      } else {
        note += char;
      }
      depth += 1;
    } else if (char === ")") {
      if (depth === 0) {
        continue;
      }
      depth -= 1;
      if (depth === 0) {
        notes.push({ at: noteStart, text: note });
      } else {
        note += char;
      }
    } else if (depth > 0) {
      note += char;
    } else {
      outside += char;
    }
  }

  if (depth > 0 && note.trim()) {
    notes.push({ at: noteStart, text: note });
  }

  let name = outside;
  const commaIndex = name.indexOf(",");

  if (commaIndex > 0) {
    notes.push({ at: commaIndex, text: name.slice(commaIndex + 1) });
    name = name.slice(0, commaIndex);
  }

  const qualifiers = notes
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.text.replace(/\s+/g, " ").replace(/^[\s,;]+|[\s,;]+$/g, ""))
    .filter((entry) => entry && !PRICE_NOTE.test(entry))
    .map((entry) => entry.replace(/,?\s*\$\d+(?:\.\d+)?\**$/, "").trim())
    .filter(Boolean);

  return {
    name: name.replace(/\s+/g, " ").trim(),
    qualifiers,
  };
}

export function parseIngredientLine(line: string): ParsedIngredient {
  const original = line.replace(/\s+/g, " ").trim();
  const empty: ParsedIngredient = {
    quantity: null,
    quantityMax: null,
    unit: null,
    name: null,
    qualifiers: null,
  };

  if (!original) {
    return empty;
  }

  let rest = original
    .replace(/^[-•*·–]\s*/, "")
    // Chefkoch plural markers: "Ei(er)", "Prise(n)", "Zehe(n)".
    .replace(/(\p{L})\((?:e|n|en|er|s|es|nen)\)(?=$|[\s,])/gu, "$1");
  let quantity: number | null = null;
  let quantityMax: number | null = null;
  let unit: string | null = null;
  const qualifiers: string[] = [];
  // "scant 1 cup flour": a measure modifier in front of the quantity.
  const leading = takeModifiers(rest);
  const leadingModifiers =
    leading.modifiers.length > 0 && LEADING_QUANTITY.test(leading.rest)
      ? leading.modifiers
      : [];
  if (leadingModifiers.length > 0) {
    rest = leading.rest;
  }

  const amountWord = rest.match(LEADING_AMOUNT_WORD);
  // "un pizzico di sale": the word counts only when a unit follows.
  const wordAmount =
    amountWord?.groups && LEADING_UNIT.test(rest.slice(amountWord[0].length))
      ? ITALIAN_AMOUNT_WORDS[amountWord.groups.word.toLowerCase()]
      : undefined;

  if (wordAmount !== undefined && amountWord) {
    quantity = wordAmount;
    rest = rest.slice(amountWord[0].length);
  }

  const quantityMatch = quantity === null ? rest.match(LEADING_QUANTITY) : null;

  if (quantityMatch?.groups) {
    quantity = parseAmount(quantityMatch.groups.amount);
    quantityMax = quantityMatch.groups.amountMax
      ? parseAmount(quantityMatch.groups.amountMax)
      : null;
    rest = rest.slice(quantityMatch[0].length);

    // "1 (14 oz) can tomatoes": a size note between quantity and unit.
    const sizeNote = rest.match(/^\(([^)]*)\)\s*/);
    if (sizeNote) {
      qualifiers.push(sizeNote[1].trim());
      rest = rest.slice(sizeNote[0].length);
    }
  }

  // "2 geh. TL Gewürzpaste": modifiers count only when a unit follows them.
  const afterQuantity = quantity !== null ? takeModifiers(rest) : null;
  const unitText =
    afterQuantity && afterQuantity.modifiers.length > 0 && LEADING_UNIT.test(afterQuantity.rest)
      ? afterQuantity
      : null;
  const unitMatch = (unitText?.rest ?? rest).match(LEADING_UNIT);

  if (unitMatch?.groups) {
    const canonical = UNIT_ALIASES[unitMatch.groups.unit.toLowerCase()];
    const remaining = (unitText?.rest ?? rest).slice(unitMatch[0].length);
    // Without a quantity, only unmistakable measure words count as a unit,
    // and only when a name follows ("Prise Salz", "pinch of salt").
    const acceptsUnit =
      quantity !== null
        ? remaining.length > 0
        : QUANTITYLESS_UNITS.has(canonical) && remaining.length > 0;

    if (canonical && acceptsUnit) {
      unit = canonical;
      rest = remaining;
      qualifiers.push(...(unitText?.modifiers ?? []));

      // Chefkoch writes the measure modifier after the unit: "1 TL, gestr. Zimt".
      const trailing = rest.match(/^,\s*/) ? takeModifiers(rest.replace(/^,\s*/, "")) : null;
      if (trailing && trailing.modifiers.length > 0) {
        qualifiers.push(...trailing.modifiers);
        rest = trailing.rest;
      }

      // Italian writes it after the unit too: "1 cucchiaino raso di zucchero".
      const italian = takeModifiers(rest);
      if (italian.modifiers.length > 0 && /^(?:di\s|d['’])/i.test(italian.rest)) {
        qualifiers.push(...italian.modifiers);
        rest = italian.rest;
      }
    }
  }

  qualifiers.unshift(...leadingModifiers);

  if (quantity !== null) {
    const alternative = rest.match(ALTERNATIVE_MEASURE);
    if (alternative?.groups) {
      qualifiers.push(alternative.groups.measure.trim());
      rest = rest.slice(alternative[0].length);
    }
  }

  const vague = rest.match(LEADING_VAGUE_AMOUNT);
  if (vague?.groups && rest.length > vague[0].length) {
    qualifiers.push(vague.groups.vague.toLowerCase());
    rest = rest.slice(vague[0].length);
  }

  rest = rest.replace(/^of\s+/i, "");
  // Italian "3 cucchiai di olio", "2 spicchi d'aglio": after a unit only.
  if (unit !== null) {
    rest = rest.replace(/^(?:di\s+|d['’]\s*)/i, "");
  }
  const split = splitQualifiers(rest);
  let name = split.name.replace(/[.;:]$/, "").trim();
  const purpose = name.match(TRAILING_PURPOSE);

  if (purpose?.groups && purpose.index && purpose.index > 0) {
    name = name.slice(0, purpose.index).trim();
    const text = purpose.groups.purpose.trim();
    qualifiers.push(/^q\.?\s?b\.?$/i.test(text) ? "q.b." : text);
  }

  qualifiers.push(...split.qualifiers);

  if (!name && quantity === null) {
    return empty;
  }

  return {
    quantity: roundQuantity(quantity),
    quantityMax: roundQuantity(quantityMax),
    unit,
    name: name || null,
    qualifiers: qualifiers.length > 0 ? qualifiers.join(", ") : null,
  };
}

/** Formats a parsed quantity for display, e.g. 1.5 → "1½", 0.333 → "⅓". */
export function formatQuantity(value: number): string {
  const whole = Math.floor(value);
  const fraction = value - whole;

  for (const [symbol, amount] of Object.entries(UNICODE_FRACTIONS)) {
    if (Math.abs(fraction - amount) < 0.01) {
      return whole > 0 ? `${whole}${symbol}` : symbol;
    }
  }

  return String(Math.round(value * 100) / 100);
}

/**
 * Every accepted spelling (lowercase) of a canonical unit, the canonical
 * label included: "cup" → ["cup", "cups", "c.", "cupful", "cupfuls"].
 * Empty for a unit the table does not know.
 */
export function unitSpellings(canonical: string): string[] {
  return Object.entries(UNIT_ALIASES)
    .filter(([, label]) => label === canonical)
    .map(([alias]) => alias);
}

/** Maps a unit spelling ("tablespoons", "Esslöffel") to its canonical label. */
export function canonicalUnit(unit: string | null): string | null {
  if (!unit) {
    return null;
  }

  return UNIT_ALIASES[unit.trim().toLowerCase()] ?? unit.trim();
}
