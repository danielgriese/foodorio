import { google } from "@ai-sdk/google";
import { generateText, NoObjectGeneratedError, Output } from "ai";
import { z } from "zod";

import { isModelConfigured, MODEL_MAX_RETRIES, modelId } from "../extraction/models";
import type { CatalogIngredient, IngredientCatalog } from "./catalog";
import { type IngredientId, mapIngredientName } from "./ingredient-mapping";

/**
 * Ingredient model pick: the second chance after the exact alias mapping
 * (ADR 0009, which amends ADR 0004).
 *
 * Interface:
 * - `mapRowsWithModelPick(rows, catalog, deps)`: maps Recipe ingredient
 *   rows. The exact mapping runs first and stays as it is. The rows it
 *   leaves unmapped go to ONE model call with the catalog. Returns the rows
 *   (confident picks mapped, source `auto`) and the unsure picks as
 *   suggestions. Never throws.
 * - `pickIngredients(lines, catalog, deps)`: the model call alone.
 * - `pickOutcome(answer, byKey)`: THE confidence rule.
 *
 * Guards against a forced match: the prompt says that null is right when
 * the catalog does not hold the food, and every key that is not a live
 * catalog key is dropped.
 *
 * Off when GOOGLE_GENERATIVE_AI_API_KEY is unset: then only the exact
 * mapping runs. The model is `modelId("ingredients")`
 * (GEMINI_INGREDIENTS_MODEL).
 */

export const PICK_CONFIDENCES = ["high", "low"] as const;
export type PickConfidence = (typeof PICK_CONFIDENCES)[number];

const AnswerSchema = z.object({
  picks: z
    .array(
      z.object({
        line: z.number().int().describe("The line number from the list."),
        key: z
          .string()
          .nullable()
          .describe("The catalog key of the same food, or null when the catalog does not hold it."),
        confidence: z
          .enum(PICK_CONFIDENCES)
          .describe("high: sure the line names exactly this catalog food (or, with null, sure the catalog lacks it). low: probably, but unsure."),
      }),
    )
    .describe("One answer per line."),
});

export type ModelPickAnswer = z.infer<typeof AnswerSchema>;

export type PickOutcome =
  | { kind: "map"; ingredient: CatalogIngredient }
  | { kind: "suggest"; ingredient: CatalogIngredient }
  | { kind: "none" };

/**
 * THE confidence rule (owner decision, issue #64):
 * - a key that is not in the catalog is dropped: none;
 * - null: none, the line stays unmapped;
 * - high: the pick maps by itself;
 * - low: the pick is a suggestion a Household member confirms or rejects.
 */
export function pickOutcome(
  answer: { key: string | null; confidence: PickConfidence },
  byKey: Map<string, CatalogIngredient>,
): PickOutcome {
  const ingredient = answer.key === null ? undefined : byKey.get(answer.key.trim());

  if (!ingredient) {
    return { kind: "none" };
  }

  return answer.confidence === "high"
    ? { kind: "map", ingredient }
    : { kind: "suggest", ingredient };
}

export const SYSTEM_PROMPT = `You map ingredient lines of recipes to a fixed Ingredient catalog for a household recipe app. Lines may be in any language, often Italian, German or English.
For each numbered line, return the catalog key of the same food, or null.
1. Use only keys from the catalog, written exactly as listed before ":".
2. The same food in another language, spelling, form, cut, or preparation is a match: "cipolla" → onion, "olio extra vergine di oliva" → olive-oil, "gehackte Petersilie" → parsley.
3. null is the right answer when the catalog does not hold that food. A related food, a substitute, or the nearest catalog entry is NOT a match: guanciale is not pancetta, margarine is not butter, crème fraîche is not sour cream, vegetable stock is not water. Never pick the closest key only because it is close.
4. confidence "high": you are sure the line names exactly this catalog food. "low": the line most likely means this food, but it is not sure: the line names two foods ("feta oder Hirtenkäse": give the first), the word has two meanings ("pepper": the spice or the vegetable; give the more likely one), or it is a variant that may be a different food. Use "low" whenever you hesitate; a member then checks the pick. With null, use "high" when you are sure the catalog lacks the food.
5. Answer every line once, with its line number.`;

function catalogText(ingredients: CatalogIngredient[]): string {
  return ingredients
    .map((ingredient) => `${ingredient.key}: ${ingredient.labelEn} / ${ingredient.labelDe}`)
    .join("\n");
}

export type PickLine = { name: string | null; original: string };

function promptText(lines: PickLine[], ingredients: CatalogIngredient[]): string {
  return [
    `Catalog (key: English / German):\n${catalogText(ingredients)}`,
    `Lines (number. ingredient name — full line):\n${lines
      .map((line, index) => `${index + 1}. ${line.name ?? line.original} — ${line.original}`)
      .join("\n")}`,
  ].join("\n\n");
}

export type PickUsage = { inputTokens: number | null; outputTokens: number | null };

/** The model seam: one call with the prompt. */
export type IngredientPickModelCall = (input: {
  modelId: string;
  system: string;
  prompt: string;
  schema: typeof AnswerSchema;
  abortSignal: AbortSignal;
}) => Promise<{ output: ModelPickAnswer; usage: PickUsage }>;

export type IngredientPickDeps = {
  configured: boolean;
  modelId: string;
  callModel: IngredientPickModelCall;
  log: (line: string) => void;
  now: () => number;
};

const callGemini: IngredientPickModelCall = async ({ modelId, system, prompt, schema, abortSignal }) => {
  const result = await generateText({
    model: google(modelId),
    output: Output.object({ schema }),
    system,
    messages: [{ role: "user", content: prompt }],
    maxRetries: MODEL_MAX_RETRIES,
    abortSignal,
  });

  return {
    output: result.output as ModelPickAnswer,
    usage: {
      inputTokens: result.usage.inputTokens ?? null,
      outputTokens: result.usage.outputTokens ?? null,
    },
  };
};

export function defaultIngredientPickDeps(): IngredientPickDeps {
  return {
    configured: isModelConfigured(),
    modelId: modelId("ingredients"),
    callModel: callGemini,
    log: (line) => console.info(line),
    now: () => Date.now(),
  };
}

/** Retries back off 2, 4, 8 s; a Capture or a member waits at most this long. */
const CALL_TIMEOUT_MS = 45_000;

export type LinePick = { line: number; outcome: PickOutcome };

export type PickRead =
  | { status: "picked"; picks: LinePick[] }
  | { status: "failed"; error: string }
  | { status: "off" }
  | { status: "nothingToPick" };

/**
 * One model call for the lines. Never throws. Logs one line per call:
 * model, lines, duration, result, counts, token usage. No line text, no key.
 */
export async function pickIngredients(
  lines: PickLine[],
  catalog: IngredientCatalog,
  deps: IngredientPickDeps = defaultIngredientPickDeps(),
): Promise<PickRead> {
  if (!deps.configured) {
    return { status: "off" };
  }

  if (lines.length === 0) {
    return { status: "nothingToPick" };
  }

  const ingredients = [...catalog.byId.values()];
  const byKey = new Map(ingredients.map((ingredient) => [ingredient.key, ingredient]));
  const started = deps.now();
  let usage: PickUsage = { inputTokens: null, outputTokens: null };
  let read: PickRead;
  let dropped = 0;

  try {
    const called = await deps.callModel({
      modelId: deps.modelId,
      system: SYSTEM_PROMPT,
      prompt: promptText(lines, ingredients),
      schema: AnswerSchema,
      abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
    usage = called.usage;
    const seen = new Set<number>();
    const picks: LinePick[] = [];

    for (const answer of called.output?.picks ?? []) {
      const line = answer.line - 1;

      if (!Number.isInteger(line) || line < 0 || line >= lines.length || seen.has(line)) {
        dropped += 1;
        continue;
      }

      seen.add(line);
      const outcome = pickOutcome(answer, byKey);

      if (outcome.kind === "none" && answer.key !== null) {
        // A key outside the catalog: a forced or invented match.
        dropped += 1;
      }

      picks.push({ line, outcome });
    }

    read = { status: "picked", picks };
  } catch (error) {
    read = {
      status: "failed",
      error: NoObjectGeneratedError.isInstance(error)
        ? "NoObjectGeneratedError"
        : error instanceof Error
          ? error.name
          : "Error",
    };
  }

  const count = (kind: PickOutcome["kind"]) =>
    read.status === "picked" ? read.picks.filter((pick) => pick.outcome.kind === kind).length : 0;

  deps.log(
    [
      "[ingredient-pick]",
      `model=${deps.modelId}`,
      `lines=${lines.length}`,
      `ms=${deps.now() - started}`,
      `result=${read.status}`,
      ...(read.status === "failed" ? [`error=${read.error}`] : []),
      ...(read.status === "picked"
        ? [`mapped=${count("map")}`, `suggested=${count("suggest")}`, `none=${count("none")}`, `dropped=${dropped}`]
        : []),
      `inputTokens=${usage.inputTokens ?? "unknown"}`,
      `outputTokens=${usage.outputTokens ?? "unknown"}`,
    ].join(" "),
  );

  return read;
}

export type PickableRow = {
  original?: string | null;
  name?: string | null;
  ingredient?: IngredientId | { id: IngredientId } | null;
  ingredientSource?: "auto" | "member" | null;
};

export type IngredientSuggestion = {
  /** Position of the row in the rows passed in. */
  position: number;
  original: string;
  ingredient: CatalogIngredient;
};

export type RowsPick<Row> = {
  rows: Row[];
  /** Rows the exact mapping mapped. */
  exact: number;
  /** Rows a confident model pick mapped. */
  model: number;
  suggestions: IngredientSuggestion[];
  status: PickRead["status"];
};

const hasIngredient = (row: PickableRow) =>
  row.ingredient !== null && row.ingredient !== undefined;

/**
 * Maps the rows that have no Ingredient yet and no member decision:
 * exact mapping first, then one model call for what is left. Confident
 * picks map (source `auto`); unsure picks become suggestions; none stays
 * unmapped. Rows with the same name share one model line.
 */
export async function mapRowsWithModelPick<Row extends PickableRow>(
  rows: Row[],
  catalog: IngredientCatalog,
  deps: IngredientPickDeps = defaultIngredientPickDeps(),
): Promise<RowsPick<Row>> {
  const next = rows.map((row) => ({ ...row }));
  let exact = 0;
  const open: number[] = [];

  next.forEach((row, position) => {
    if (row.ingredientSource === "member" || hasIngredient(row) || !row.original?.trim()) {
      return;
    }

    const mapped = mapIngredientName(catalog.index, row.name);

    if (mapped !== null) {
      next[position] = { ...row, ingredient: mapped, ingredientSource: "auto" };
      exact += 1;
      return;
    }

    open.push(position);
  });

  const lineOf = new Map<string, number>();
  const lines: PickLine[] = [];
  const positionLine = new Map<number, number>();

  for (const position of open) {
    const row = next[position];
    const text = (row.name ?? row.original ?? "").trim().toLowerCase();

    if (!lineOf.has(text)) {
      lineOf.set(text, lines.length);
      lines.push({ name: row.name ?? null, original: row.original ?? "" });
    }

    positionLine.set(position, lineOf.get(text)!);
  }

  const read = await pickIngredients(lines, catalog, deps);
  let model = 0;
  const suggestions: IngredientSuggestion[] = [];

  if (read.status === "picked") {
    const outcomes = new Map(read.picks.map((pick) => [pick.line, pick.outcome]));

    for (const position of open) {
      const outcome = outcomes.get(positionLine.get(position)!);

      if (outcome?.kind === "map") {
        next[position] = {
          ...next[position],
          ingredient: outcome.ingredient.id,
          ingredientSource: "auto",
        };
        model += 1;
      } else if (outcome?.kind === "suggest") {
        suggestions.push({
          position,
          original: next[position].original ?? "",
          ingredient: outcome.ingredient,
        });
      }
    }
  }

  return { rows: next as Row[], exact, model, suggestions, status: read.status };
}
