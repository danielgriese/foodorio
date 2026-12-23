import { google } from "@ai-sdk/google";
import { generateText, type ModelMessage, Output } from "ai";
import { z } from "zod";

import { isModelConfigured, MODEL_MAX_RETRIES, modelId } from "../extraction/models";
import type { GrapeCatalog } from "./grape-catalog";
import {
  isVintage,
  isWineCountry,
  normalizeWineText,
  WINE_LIMITS,
  WINE_STYLES,
  type WineCountry,
  type WineEstimateField,
  type WineStyle,
} from "./wine-model";

/**
 * The read of a Wine Capture: label photos in, the fields of a Wine out.
 *
 * Interface:
 * - `readWineLabel(photos, catalog, deps)` → `read` with a `LabelReading`,
 *   `failed`, or `off` (no model key). Never throws: after a failed read the
 *   member fills the fields.
 * - `readingFrom(label, lookup, catalog)`: the rules, pure.
 *
 * Two model calls:
 * 1. The label read. Every value says whether it is printed or inferred.
 * 2. The lookup: what the model knows about this Wine. It fills only what
 *    the label does not say, and it maps grape names that no Grape alias
 *    holds. When it fails, the label read stands alone.
 *
 * Rules:
 * - A vintage must be printed. Grapes come from the label, else from the
 *   lookup, never from a guess in the label read.
 * - A name that is only the grape, the appellation, the classification, the
 *   region or the producer is no name.
 * - Everything inferred or looked up is an Estimate.
 * - No web search is involved, and no outside rating or price is asked for.
 *
 * The prompt and the choice of model come from the comparison in
 * docs/research/wine-label-reading.md (branch research/wine-label-reading).
 */

export type LabelReading = {
  producer: string | null;
  name: string | null;
  /** A read name that was cleared, because it is no name of its own. */
  clearedName: string | null;
  vintage: number | null;
  style: WineStyle | null;
  grapes: { name: string; share: number | null; grapeKey: string | null; grapeName: string | null }[];
  region: string | null;
  country: WineCountry | null;
  appellation: string | null;
  estimates: WineEstimateField[];
  /** `[top, left, bottom, right]` of the front label, in 0–1000. */
  labelBox: number[] | null;
  /** The photos show more than one Wine; the most prominent one was read. */
  severalWines: boolean;
};

const basis = z.enum(["printed", "inferred"]).nullable();
const textFact = z.object({ value: z.string().nullable(), basis });
const styleSchema = z.enum(WINE_STYLES);
const countryText = "ISO 3166 two-letter code, for example DE, FR, IT.";

const LabelSchema = z.object({
  wineCount: z.number().int().describe("How many different wines the photos show."),
  labelBox: z
    .array(z.number())
    .nullable()
    .describe("Front label in photo 1 as [ymin, xmin, ymax, xmax], 0-1000. null when not visible."),
  producer: textFact,
  name: textFact,
  vintage: z.object({ value: z.number().int().nullable(), basis }),
  grapes: z
    .array(z.object({ name: z.string(), percent: z.number().nullable() }))
    .describe("Only grapes printed on a label. Empty when none is printed."),
  appellation: textFact,
  classification: textFact,
  region: textFact,
  country: z.object({ value: z.string().nullable().describe(countryText), basis }),
  style: z.object({ value: styleSchema.nullable(), basis }),
});
export type LabelAnswer = z.infer<typeof LabelSchema>;

const LookupSchema = z.object({
  grapes: z
    .array(
      z.object({
        name: z.string().describe("The usual name of the grape."),
        percent: z.number().nullable().describe("Share of the blend, or null when not sure."),
        key: z.string().nullable().describe("The key from the grape list, or null."),
      }),
    )
    .describe("The grapes of this wine, the largest share first. Empty when not sure."),
  printedGrapeKeys: z
    .array(z.object({ name: z.string(), key: z.string().nullable() }))
    .describe("For each printed grape: the key of the same grape from the grape list, or null."),
  appellation: z.string().nullable(),
  region: z.string().nullable().describe("The wine region, for example Bordeaux, Mosel, Toscana."),
  country: z.string().nullable().describe(countryText),
  style: styleSchema.nullable(),
});
export type LookupAnswer = z.infer<typeof LookupSchema>;

export const LABEL_PROMPT = `You read wine labels from photos of one bottle (front label, back label, or both).
Merge the photos into one wine. Prefer the printed text; copy names as printed (keep accents).
Never guess a printed fact. Vintage and grapes must be printed on a label, else null or empty.
Producer, appellation, region, country, and style may be inferred from wine knowledge only when clearly implied; mark them basis 'inferred'.
If a word is cut off or unreadable, give what is legible.
If the photos show several different wines, set wineCount and read only the most prominent one.
Producer: the estate, château, domaine, winery or brand that makes the wine, as printed (e.g. 'Château Desmirail', 'Dr. Loosen'). If only a bottler line names a company, use it.
Name: the cuvée, vineyard or fantasy name that tells this wine apart from the producer's other wines. It is never the producer, a grape, the appellation, a classification, or a style word. null when the label has no such name.
Write names in normal capitalization even when the label uses capitals. Complete a word cut off at a label edge only when another photo shows it in full; else keep the visible part.`;

export const LOOKUP_PROMPT = `You know wines. For one wine, say which grapes it is made of, where it comes from, and its style.
1. Use what you know about this very wine first. Else use what the rules of its appellation, or the common practice of its region, make very likely.
2. When you are not sure, return null or an empty list. Never invent a wine.
3. Give a percent only when you know the usual blend of this wine. A wine of one grape by law or by name has 100.
4. A key names exactly the same grape as the list entry, maybe under another name. A related grape is not a match: then the key is null.
5. style: red, white, rose, sparkling, sweet (dessert wine), fortified, or orange (white grapes with skin contact). A dry or off-dry still wine is red, white or rose.`;

const appellationWords = new Set("aoc aop ac igp doc docg do doca dop igt vdp appellation controlee protegee origine contrôlée protégée".split(" "));

const clean = (value: string | null | undefined): string | null => {
  const text = value?.replace(/\s+/g, " ").trim().slice(0, WINE_LIMITS.text);
  return text || null;
};
/** A name without the words every label of an appellation prints. */
const bare = (value: string | null | undefined) =>
  normalizeWineText(value)
    .split(" ")
    .filter((word) => !appellationWords.has(word))
    .join(" ");
const share = (percent: number | null) =>
  percent !== null && percent > 0 && percent <= 100 ? Math.round(percent * 10) / 10 : null;

export function readingFrom(
  label: LabelAnswer,
  lookup: LookupAnswer | null,
  catalog: GrapeCatalog,
): LabelReading {
  const estimates: WineEstimateField[] = [];
  /** The label's value, else the looked-up one; notes whether it is an Estimate. */
  const pick = <Value>(
    field: WineEstimateField,
    printed: { value: Value | null; basis: "printed" | "inferred" | null },
    known: Value | null | undefined,
  ): Value | null => {
    const value = printed.value ?? known ?? null;
    if (value !== null && !(printed.value !== null && printed.basis === "printed")) {
      estimates.push(field);
    }
    return value;
  };
  const country = (value: string | null | undefined): WineCountry | null => {
    const code = value?.trim().toUpperCase();
    return isWineCountry(code) ? code : null;
  };

  const printedGrapes = label.grapes.flatMap((row) => {
    const name = clean(row.name);
    return name ? [{ name, share: share(row.percent) }] : [];
  });
  const grapeRows = printedGrapes.length > 0
    ? printedGrapes.map((row) => {
        const picked = lookup?.printedGrapeKeys.find(
          (answer) => normalizeWineText(answer.name) === normalizeWineText(row.name),
        );
        return { ...row, grape: catalog.byName(row.name) ?? catalog.byKey(picked?.key ?? "") };
      })
    : // Without a producer the lookup only knows what the region grows.
      (label.producer.value ? (lookup?.grapes ?? []) : []).flatMap((row) => {
        const name = clean(row.name);
        return name
          ? [
              {
                name,
                share: share(row.percent),
                grape: catalog.byName(name) ?? catalog.byKey(row.key ?? ""),
              },
            ]
          : [];
      });
  if (printedGrapes.length === 0 && grapeRows.length > 0) {
    estimates.push("grapes");
  }

  const producer = clean(label.producer.value);
  const appellation = pick(
    "appellation",
    { ...label.appellation, value: clean(label.appellation.value) },
    clean(lookup?.appellation),
  );
  const region = pick(
    "region",
    { ...label.region, value: clean(label.region.value) },
    clean(lookup?.region),
  );
  const readName = clean(label.name.value);
  const noNames = [producer, appellation, region, label.classification.value].map(bare);
  const isNoName =
    readName !== null &&
    (bare(readName) === "" ||
      noNames.includes(bare(readName)) ||
      catalog.byName(readName) !== null ||
      printedGrapes.some((row) => normalizeWineText(row.name) === normalizeWineText(readName)));
  const vintage = label.vintage.value;

  return {
    producer,
    name: isNoName ? null : readName,
    clearedName: isNoName ? readName : null,
    vintage:
      vintage !== null && label.vintage.basis === "printed" && isVintage(vintage) ? vintage : null,
    style: pick("style", label.style, lookup?.style),
    grapes: grapeRows.slice(0, WINE_LIMITS.grapes).map((row) => ({
      name: row.name,
      share: row.share,
      grapeKey: row.grape?.key ?? null,
      grapeName: row.grape?.name ?? null,
    })),
    region,
    country: pick(
      "country",
      { ...label.country, value: country(label.country.value) },
      country(lookup?.country),
    ),
    appellation,
    estimates,
    labelBox: label.labelBox,
    severalWines: label.wineCount > 1,
  };
}

/** The model seam: one call that answers with an object of the schema. */
export type WineModelCall = <Answer>(input: {
  system: string;
  content: Extract<ModelMessage, { role: "user" }>["content"];
  schema: z.ZodType<Answer>;
  abortSignal: AbortSignal;
}) => Promise<Answer>;

export type LabelReadDeps = {
  configured: boolean;
  callModel: WineModelCall;
  log: (line: string) => void;
};

const callGemini: WineModelCall = async ({ system, content, schema, abortSignal }) => {
  const { output } = await generateText({
    model: google(modelId("wine")),
    output: Output.object({ schema }),
    system,
    messages: [{ role: "user", content }],
    maxRetries: MODEL_MAX_RETRIES,
    abortSignal,
  });
  return output;
};

export function defaultLabelReadDeps(): LabelReadDeps {
  return {
    configured: isModelConfigured(),
    callModel: callGemini,
    log: (line) => console.info(line),
  };
}

/** The member waits in front of the screen, so a call ends early. */
const READ_TIMEOUT_MS = 30_000;
const LOOKUP_TIMEOUT_MS = 15_000;

function lookupText(label: LabelAnswer, catalog: GrapeCatalog): string {
  const lines = {
    Producer: label.producer.value,
    Name: label.name.value,
    Vintage: label.vintage.value,
    Appellation: label.appellation.value,
    Classification: label.classification.value,
    Region: label.region.value,
    Country: label.country.value,
    Style: label.style.value,
    "Printed grapes": label.grapes.map((grape) => grape.name).join(", "),
  };

  return [
    `Grape list (key: name):\n${catalog.grapes.map(({ key, name }) => `${key}: ${name}`).join("\n")}`,
    `Wine:\n${Object.entries(lines)
      .filter(([, value]) => value)
      .map(([field, value]) => `${field}: ${value}`)
      .join("\n")}`,
  ].join("\n\n");
}

export async function readWineLabel(
  photos: { mediaType: "image/jpeg"; data: string }[],
  catalog: GrapeCatalog,
  deps: LabelReadDeps = defaultLabelReadDeps(),
): Promise<{ status: "read"; reading: LabelReading } | { status: "failed" } | { status: "off" }> {
  if (!deps.configured) {
    return { status: "off" };
  }

  const startedAt = Date.now();
  // Gemini sometimes ends a call without any output; one more call covers that.
  const attempt = async <Answer>(call: () => Promise<Answer>): Promise<Answer> => {
    try {
      return await call();
    } catch {
      return call();
    }
  };
  const readSignal = AbortSignal.timeout(READ_TIMEOUT_MS);
  let label: LabelAnswer;

  try {
    label = await attempt(() =>
      deps.callModel({
        system: LABEL_PROMPT,
        content: [
          ...photos.map((photo) => ({ type: "file" as const, ...photo })),
          {
            type: "text",
            text:
              photos.length > 1
                ? "Photo 1 is the front label, photo 2 the back label. Read this wine."
                : "The photo is the front label. Read this wine.",
          },
        ],
        schema: LabelSchema,
        abortSignal: readSignal,
      }),
    );
  } catch (error) {
    deps.log(`[wine-label] failed ms=${Date.now() - startedAt} error=${(error as Error).name}`);
    return { status: "failed" };
  }

  const readMs = Date.now() - startedAt;
  let lookup: LookupAnswer | null = null;

  if (label.producer.value || label.appellation.value) {
    try {
      lookup = await deps.callModel({
        system: LOOKUP_PROMPT,
        content: [{ type: "text", text: lookupText(label, catalog) }],
        schema: LookupSchema,
        abortSignal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      });
    } catch (error) {
      deps.log(`[wine-label] lookup failed error=${(error as Error).name}`);
    }
  }

  deps.log(
    `[wine-label] read photos=${photos.length} readMs=${readMs} totalMs=${Date.now() - startedAt} lookup=${lookup !== null}`,
  );
  return { status: "read", reading: readingFrom(label, lookup, catalog) };
}
