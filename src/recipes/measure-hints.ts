import { canonicalUnit, unitSpellings } from "./ingredient-parser";

/**
 * Unit words across languages, and metric hints for US measures (issue #67,
 * round 2). Pure, so the client can share it.
 *
 * Interface:
 * - `keepsUnit(original, translated, unit)`: the translated line still
 *   names the original line's unit, as written or as a known equivalent
 *   ("EL" ↔ "tbsp" ↔ "cucchiaio").
 * - `withIngredientHint(text, row, language)`: inserts the metric value of
 *   a US measure after its unit word: "1 cup (240 ml) flour".
 * - `withTemperatureHints(text)`: inserts °C after a Fahrenheit value:
 *   "350°F (175 °C)".
 *
 * Rules:
 * - The equivalence is built from the parser's unit table
 *   (`src/recipes/ingredient-parser.ts`): a group lists canonical units
 *   that name the same measure in German, English and Italian; every
 *   spelling of every member counts.
 * - Hints are computed in code, never by the model. Volume stays volume
 *   and weight stays weight: cup, fl oz, pint, quart and gallon get ml or
 *   l; oz and lb get g or kg. tbsp and tsp get no hint (EL and TL are the
 *   same kitchen spoons).
 * - A line that already holds a metric value of the same kind gets no
 *   hint.
 */

/** Canonical units (parser labels) that name the same measure. */
const UNIT_GROUPS: string[][] = [
  ["EL", "tbsp", "cucchiaio"],
  ["TL", "tsp", "cucchiaino"],
  ["Prise", "Msp.", "pinch", "pizzico"],
  ["Stange", "stalk", "stick"],
  ["Tasse", "cup", "tazza"],
  ["Zehe", "clove", "spicchio"],
  ["Dose", "can", "scatola"],
  ["Pck.", "package", "bustina", "confezione"],
  ["Bund", "bunch", "mazzetto", "ciuffo"],
  ["Zweig", "Stiel", "sprig", "rametto"],
  ["Scheibe", "slice", "fetta"],
  ["Handvoll", "handful", "manciata"],
  ["Stück", "piece", "pezzo"],
  ["Kopf", "head"],
  ["Glas", "jar", "barattolo", "bicchiere"],
  ["Flasche", "bottle"],
  ["Blatt", "foglia"],
  ["Spritzer", "Schuss", "Tropfen", "dash", "goccio"],
  ["Würfel", "cubetto"],
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Every spelling (lowercase) of a unit: its parser aliases, or the unit itself when unknown. */
function spellingsOf(unit: string): string[] {
  const canonical = canonicalUnit(unit) ?? unit;
  return [...new Set([unit.toLowerCase(), canonical.toLowerCase(), ...unitSpellings(canonical)])];
}

function equivalentCanonicals(unit: string): string[] {
  const canonical = canonicalUnit(unit) ?? unit;
  return UNIT_GROUPS.find((group) => group.includes(canonical)) ?? [canonical];
}

/**
 * Finds a spelling as a whole word, or (for spellings of 4+ letters) as the
 * end of a compound word: "Knoblauchzehe", "Zimtstange".
 */
function findSpelling(text: string, spellings: string[]): RegExpExecArray | null {
  const sorted = [...spellings].sort((a, b) => b.length - a.length);
  const words = sorted.map(escape).join("|");
  const tails = sorted.filter((spelling) => /^\p{L}{4,}$/u.test(spelling)).map(escape).join("|");
  const pattern = tails
    ? `(?<!\\p{L})(?:${words})(?!\\p{L})|(?<=\\p{L})(?:${tails})(?!\\p{L})`
    : `(?<!\\p{L})(?:${words})(?!\\p{L})`;

  return new RegExp(pattern, "iu").exec(text);
}

/**
 * THE unit rule: when the original line names its unit, the translated
 * line names it too, as written or as a known equivalent.
 */
export function keepsUnit(original: string, translated: string, unit: string | null): boolean {
  if (!unit?.trim()) {
    return true;
  }
  if (!findSpelling(original, spellingsOf(unit.trim()))) {
    return true;
  }

  const spellings = equivalentCanonicals(unit.trim()).flatMap(spellingsOf);
  return findSpelling(translated, spellings) !== null;
}

// ---------------------------------------------------------------------------
// Metric hints

/** US volume units in ml. The cup is the US legal cup (240 ml, nutrition labels). */
const VOLUME_ML: Record<string, number> = {
  cup: 240,
  "fl oz": 29.5735,
  pint: 473.176,
  quart: 946.353,
  gallon: 3785.41,
};

/** Weight units in g; exact definitions. */
const WEIGHT_G: Record<string, number> = {
  oz: 28.349523125,
  lb: 453.59237,
};

export type HintLanguage = "de" | "en" | (string & {});

/**
 * Rounds a metric amount to what a cook measures: below 50 to 1, below
 * 250 to 5, below 1000 to 10; from 1000 on in l or kg to 0.05.
 */
function metricAmount(value: number, small: "ml" | "g", big: "l" | "kg", inBig: boolean) {
  if (inBig) {
    return { amount: Math.round(value / 50) * 0.05, unit: big };
  }
  const step = value < 50 ? 1 : value < 250 ? 5 : 10;
  return { amount: Math.max(1, Math.round(value / step) * step), unit: small };
}

function formatAmount(amount: number, language: HintLanguage): string {
  const text = String(Math.round(amount * 100) / 100);
  return language === "de" ? text.replace(".", ",") : text;
}

/**
 * The metric value of a parsed US measure: "240 ml", "120–240 ml", "230 g";
 * null for any other unit or without a quantity.
 */
export function measureHint(
  row: { quantity?: number | null; quantityMax?: number | null; unit?: string | null },
  language: HintLanguage,
): string | null {
  const unit = canonicalUnit(row.unit ?? null);
  if (!unit || row.quantity === null || row.quantity === undefined || row.quantity <= 0) {
    return null;
  }

  const volume = VOLUME_ML[unit];
  const weight = WEIGHT_G[unit];
  const factor = volume ?? weight;
  if (!factor) {
    return null;
  }

  const values = [row.quantity, ...(row.quantityMax ? [row.quantityMax] : [])].map((value) => value * factor);
  // Both ends of a range use one unit: the one of the larger end.
  const inBig = Math.max(...values) >= 995;
  const parts = values.map((value) =>
    volume ? metricAmount(value, "ml", "l", inBig) : metricAmount(value, "g", "kg", inBig),
  );

  return `${parts.map(({ amount }) => formatAmount(amount, language)).join("–")} ${parts[0].unit}`;
}

const METRIC_VOLUME = /\d\s*(?:ml|cl|dl|l|liter|litre|liters|litres)(?!\p{L})/iu;
const METRIC_WEIGHT = /\d\s*(?:g|kg|gr|gramm|grams?|grammi)(?!\p{L})/iu;

/**
 * Inserts the hint of the original row after the unit word of the line the
 * member reads (translated or original): "1 cup (240 ml) Mehl". A bracket
 * that only repeats the unit takes the hint in: "2 Tassen (cups, 480 ml)".
 * Unchanged when there is no hint, the line already holds a metric value
 * of the same kind, or the line does not name the unit.
 */
export function withIngredientHint(
  text: string,
  row: { quantity?: number | null; quantityMax?: number | null; unit?: string | null },
  language: HintLanguage,
): string {
  const hint = measureHint(row, language);
  const unit = canonicalUnit(row.unit ?? null);
  if (!hint || !unit) {
    return text;
  }
  if ((VOLUME_ML[unit] ? METRIC_VOLUME : METRIC_WEIGHT).test(text)) {
    return text;
  }

  const ownSpellings = spellingsOf(unit);
  const found = findSpelling(text, equivalentCanonicals(unit).flatMap(spellingsOf));
  if (!found) {
    return text;
  }

  const end = found.index + found[0].length;
  const bracket = /^\s*\(([^()]*)\)/u.exec(text.slice(end));
  if (bracket && findSpelling(bracket[1], ownSpellings)?.[0].length === bracket[1].trim().length) {
    const close = end + bracket[0].length - 1;
    return `${text.slice(0, close)}, ${hint}${text.slice(close)}`;
  }

  return `${text.slice(0, end)} (${hint})${text.slice(end)}`;
}

/** "350°F", "350 °F", "350-375 °F", "350 degrees F", "350 Grad Fahrenheit". */
const FAHRENHEIT =
  /(?<![\d.,])(\d{2,3})(?:\s*[-–]\s*(\d{2,3}))?\s*(?:°\s*F|º\s*F|℉|°\s*Fahrenheit|degrees?\s+(?:F|Fahrenheit)|Grad\s+Fahrenheit)(?!\p{L})/giu;
const CELSIUS_NEARBY = /^[^.;\n]{0,12}?(?:°\s*C|º\s*C|℃|Celsius|Grad\b)/iu;

const celsius = (fahrenheit: number) => Math.round(((fahrenheit - 32) * 5) / 9 / 5) * 5;

/**
 * Inserts the °C value after each Fahrenheit value, rounded to 5 °C (oven
 * steps): "350°F (175 °C)". A value that already has °C next to it stays.
 */
export function withTemperatureHints(text: string): string {
  return text.replace(FAHRENHEIT, (match, low: string, high: string | undefined, offset: number) => {
    if (CELSIUS_NEARBY.test(text.slice(offset + match.length))) {
      return match;
    }
    const value = high ? `${celsius(Number(low))}–${celsius(Number(high))}` : `${celsius(Number(low))}`;
    return `${match} (${value} °C)`;
  });
}
