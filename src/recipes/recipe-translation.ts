import { createHash } from "node:crypto";

import { google } from "@ai-sdk/google";
import { generateText, NoObjectGeneratedError, Output } from "ai";
import type { PayloadRequest } from "payload";
import { z } from "zod";

import { requireActiveHouseholdMembership } from "../access/household-access";
import { isModelConfigured, MODEL_MAX_RETRIES, modelId } from "../extraction/models";
import type { Recipe, RecipeTranslation } from "../payload-types";
import {
  type AppLanguage,
  DEFAULT_APP_LANGUAGE,
  isAppLanguage,
  languageName,
  normalizeLanguageCode,
} from "./languages";

/**
 * Recipe translation on request (issue #67).
 *
 * A Recipe keeps its original text. A translation is its own stored record
 * per Recipe and app language (collection `recipe-translations`): title,
 * description, notes, Ingredient lines and steps. Every Household member
 * sees the same stored translation; it is made again only when the
 * Recipe's text changed since (then it is stale).
 *
 * Interface:
 * - `recipeTranslationView(req, recipeId)`: what Recipe detail shows for
 *   the calling member: their app language, the Recipe's language, the
 *   stored translation into the member's language (fresh or stale), and
 *   whether the "Translate" action is offered.
 * - `translateRecipe(req, { recipeId, language }, deps)`: makes or reuses
 *   the stored translation → translated, reused, sameLanguage (stores the
 *   detected Recipe language), or a typed failure: off, nothingToTranslate,
 *   failed. Never throws for a model problem.
 * - `setMemberLanguage(req, language)`: the calling member's app language.
 *
 * Rules:
 * - Amounts and units stay exactly as written. The prompt forbids
 *   converting or rounding, and `keepsAmounts` checks every translated
 *   line: a line that lost a number (or the unit) of its original keeps
 *   the original line (`keptOriginal`).
 * - The action is not offered when the Recipe's language is the member's
 *   language. A Recipe whose language is unknown (saved before Captures
 *   stored it) gets the action; the model then detects the language, and
 *   when it already is the member's language nothing is stored but the
 *   language.
 * - Off when `isModelConfigured()` is false. Stored translations still
 *   show; no new ones are made.
 *
 * Model: `modelId("translation")` (GEMINI_TRANSLATION_MODEL). One call per
 * translation, one log line per call (no Recipe text, no key).
 */

export const TRANSLATION_MESSAGES = {
  off: "Translation is off.",
  nothingToTranslate: "This Recipe has no ingredients or steps to translate.",
  failed: "The translation did not work. Try again.",
} as const;

/** A stored translation, as Recipe detail reads it. */
export type StoredTranslation = {
  language: AppLanguage;
  sourceLanguage: string | null;
  title: string;
  description: string | null;
  notes: string | null;
  ingredients: {
    heading: string | null;
    text: string;
    name: string | null;
    qualifiers: string | null;
    keptOriginal: boolean;
  }[];
  steps: { heading: string | null; text: string; keptOriginal: boolean }[];
  translatedAt: string;
};

export type RecipeTranslationView = {
  recipeId: number;
  memberLanguage: AppLanguage;
  /** ISO 639-1, or null while unknown. */
  recipeLanguage: string | null;
  /** The "Translate to …" action is offered. */
  canTranslate: boolean;
  /** The stored translation into the member's language, or null. */
  translation: StoredTranslation | null;
  /** The Recipe's text changed since the translation was made. */
  stale: boolean;
};

export type TranslateOutcome =
  | { status: "translated" | "reused" | "sameLanguage"; view: RecipeTranslationView }
  | { status: "off" }
  | { status: "nothingToTranslate" }
  | { status: "failed"; error: string };

// ---------------------------------------------------------------------------
// The original text and its hash

type OriginalText = {
  title: string;
  description: string | null;
  notes: string | null;
  ingredients: {
    heading: string | null;
    original: string;
    unit: string | null;
    name: string | null;
    qualifiers: string | null;
  }[];
  steps: { heading: string | null; text: string }[];
};

function originalText(recipe: Recipe): OriginalText {
  const text = (value: string | null | undefined) => value?.trim() || null;

  return {
    title: recipe.title,
    description: text(recipe.description),
    notes: text(recipe.notes),
    ingredients: (recipe.ingredients ?? []).map((row) => ({
      heading: text(row.heading),
      original: row.original,
      unit: text(row.unit),
      name: text(row.name),
      qualifiers: text(row.qualifiers),
    })),
    steps: (recipe.steps ?? []).map((step) => ({ heading: text(step.heading), text: step.text })),
  };
}

/** The hash of the member-visible original text; a change makes a translation stale. */
export function recipeTextHash(recipe: Recipe): string {
  return createHash("sha256").update(JSON.stringify(originalText(recipe))).digest("hex");
}

function hasTranslatableText(recipe: Recipe): boolean {
  return (recipe.ingredients ?? []).length > 0 || (recipe.steps ?? []).length > 0;
}

// ---------------------------------------------------------------------------
// The amount guard

/** Numbers as written: "250", "1,5", "0.5", and fraction characters. */
const NUMBER_PATTERN = /\d+(?:[.,]\d+)*|[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g;

function numbersIn(text: string): string[] {
  return text.match(NUMBER_PATTERN) ?? [];
}

/**
 * THE amount rule: the translated line still holds every number of the
 * original line, as written, as often as the original holds it; and the
 * unit, when the original line names it. Otherwise the original line stays.
 */
export function keepsAmounts(original: string, translated: string, unit: string | null = null): boolean {
  const left = [...numbersIn(translated)];

  for (const number of numbersIn(original)) {
    const index = left.indexOf(number);
    if (index === -1) {
      return false;
    }
    left.splice(index, 1);
  }

  if (unit && original.toLowerCase().includes(unit.toLowerCase())) {
    return translated.toLowerCase().includes(unit.toLowerCase());
  }

  return true;
}

/** What a line holds besides its numbers, name and qualifiers: the unit as written. */
function lineRest(line: string, name: string | null, qualifiers: string | null): string {
  let rest = line.toLowerCase();
  for (const part of [name, qualifiers]) {
    if (part) {
      rest = rest.replace(part.toLowerCase(), " ");
    }
  }
  return rest.replace(NUMBER_PATTERN, " ").replace(/[\s,;:()/\-–.·]+/g, " ").trim();
}

/**
 * Recipe detail shows a parsed row as name + scaled amount, the amount
 * from the Recipe's own row. That is safe for a translated row only when
 * the translated name and qualifiers hold everything but the amount: the
 * rest of the translated line is the rest of the original line (the unit
 * as written). Otherwise ("2 cucchiai di olio" → name "olive oil" without
 * "tablespoons") the row shows its whole translated line.
 */
export function namesFitLine(
  original: { original: string; name: string | null; qualifiers: string | null },
  translated: { text: string; name: string | null; qualifiers: string | null },
): boolean {
  return (
    Boolean(original.name && translated.name) &&
    lineRest(original.original, original.name, original.qualifiers) ===
      lineRest(translated.text, translated.name, translated.qualifiers)
  );
}

// ---------------------------------------------------------------------------
// The model call

const nullableString = z.string().nullable();

function answerSchema() {
  return z.object({
    sourceLanguage: z
      .string()
      .describe("ISO 639-1 code of the language the recipe is written in, e.g. 'en', 'de', 'it'."),
    alreadyInTargetLanguage: z
      .boolean()
      .describe("True when the recipe is already written in the target language. Then return empty lists and copy the title."),
    title: z.string(),
    description: nullableString.describe("null when the input has none."),
    notes: nullableString.describe("null when the input has none."),
    ingredients: z
      .array(
        z.object({
          heading: nullableString.describe("The translated group heading; null when the input row has none."),
          text: z.string().describe("The whole ingredient line, translated; every number and unit exactly as in the input."),
          name: nullableString.describe("The translated ingredient name; null when the input row has none."),
          qualifiers: nullableString.describe("The translated qualifiers; null when the input row has none."),
        }),
      )
      .describe("One entry per input ingredient row, same order and count."),
    steps: z
      .array(
        z.object({
          heading: nullableString.describe("The translated heading; null when the input step has none."),
          text: z.string().describe("The translated step; every number and unit exactly as in the input."),
        }),
      )
      .describe("One entry per input step, same order and count."),
  });
}

export type TranslationAnswer = z.infer<ReturnType<typeof answerSchema>>;

const SYSTEM_PROMPT = `You translate cooking recipes for a household recipe app.
Translate the title, description, notes, every ingredient row, and every step into the target language. Write natural, plain cooking language that a home cook in that language uses.
Rules:
1. Amounts and units stay exactly as written. Copy every number, fraction, range, and unit unchanged, in the same notation ("2 cups" stays "2 cups", "1,5 EL" stays "1,5 EL", "½ tsp" stays "½ tsp", "350°F" stays "350°F"). Never convert units, never round, never write a number as a word or a word as a number.
2. Return exactly one ingredient row per input row and one step per input step, in the same order. Never merge, split, add, or drop rows or steps.
3. For an ingredient row, "text" is the whole translated line. Translate "name" and "qualifiers" when the input row has them; else null. Translate every word of them, measure words included ("cucchiai di olio" → "tablespoons of oil"); never move a word out of them.
4. Keep headings as headings; null when the input has none. Keep brand names and proper names.
5. First detect the language of the recipe and give its ISO 639-1 code in "sourceLanguage". If the recipe is already written in the target language, set alreadyInTargetLanguage to true, copy the title, and return empty lists.`;

function promptText(text: OriginalText, language: AppLanguage): string {
  const input = {
    title: text.title,
    description: text.description,
    notes: text.notes,
    ingredients: text.ingredients.map(({ heading, original, name, qualifiers }) => ({
      heading,
      text: original,
      name,
      qualifiers,
    })),
    steps: text.steps,
  };

  return [
    `Target language: ${languageName(language)} (${language}).`,
    `Recipe (JSON):\n${JSON.stringify(input, null, 1)}`,
    `Translate it into ${languageName(language)}.`,
  ].join("\n\n");
}

export type TranslationUsage = { inputTokens: number | null; outputTokens: number | null };

/** The model seam: one structured call. */
export type TranslationModelCall = (input: {
  modelId: string;
  system: string;
  prompt: string;
  schema: ReturnType<typeof answerSchema>;
  abortSignal: AbortSignal;
}) => Promise<{ output: TranslationAnswer; usage: TranslationUsage }>;

export type RecipeTranslationDeps = {
  configured: boolean;
  modelId: string;
  callModel: TranslationModelCall;
  log: (line: string) => void;
  now: () => number;
};

const callGemini: TranslationModelCall = async ({ modelId, system, prompt, schema, abortSignal }) => {
  const result = await generateText({
    model: google(modelId),
    output: Output.object({ schema }),
    system,
    prompt,
    maxRetries: MODEL_MAX_RETRIES,
    abortSignal,
  });

  return {
    output: result.output as TranslationAnswer,
    usage: {
      inputTokens: result.usage.inputTokens ?? null,
      outputTokens: result.usage.outputTokens ?? null,
    },
  };
};

export function defaultRecipeTranslationDeps(): RecipeTranslationDeps {
  return {
    configured: isModelConfigured(),
    modelId: modelId("translation"),
    callModel: callGemini,
    log: (line) => console.info(line),
    now: () => Date.now(),
  };
}

/** Retries back off 2, 4, 8 s; a member waits at most this long. */
const CALL_TIMEOUT_MS = 90_000;

// ---------------------------------------------------------------------------
// Model answer → stored rows

type TranslatedRows = Pick<
  StoredTranslation,
  "title" | "description" | "notes" | "ingredients" | "steps"
>;

/**
 * Applies the row rules to a model answer. Null when the rows do not line
 * up with the original (another count), so nothing is stored.
 */
export function translatedRows(text: OriginalText, answer: TranslationAnswer): TranslatedRows | null {
  if (
    answer.ingredients.length !== text.ingredients.length ||
    answer.steps.length !== text.steps.length
  ) {
    return null;
  }

  const clean = (value: string | null | undefined) => value?.trim() || null;

  return {
    title: clean(answer.title) ?? text.title,
    description: text.description ? (clean(answer.description) ?? text.description) : null,
    notes: text.notes ? (clean(answer.notes) ?? text.notes) : null,
    ingredients: text.ingredients.map((row, index) => {
      const translated = answer.ingredients[index];
      const heading = row.heading ? (clean(translated.heading) ?? row.heading) : null;
      const line = clean(translated.text);

      if (!line || !keepsAmounts(row.original, line, row.unit)) {
        return {
          heading,
          text: row.original,
          name: row.name,
          qualifiers: row.qualifiers,
          keptOriginal: true,
        };
      }

      const name = row.name ? clean(translated.name) : null;
      const qualifiers = row.qualifiers ? clean(translated.qualifiers) : null;
      const fits = namesFitLine(row, { text: line, name, qualifiers });

      // Without fitting parts, Recipe detail shows the whole line.
      return {
        heading,
        text: line,
        name: fits ? name : null,
        qualifiers: fits ? qualifiers : null,
        keptOriginal: false,
      };
    }),
    steps: text.steps.map((step, index) => {
      const translated = answer.steps[index];
      const heading = step.heading ? (clean(translated.heading) ?? step.heading) : null;
      const line = clean(translated.text);

      return line && keepsAmounts(step.text, line)
        ? { heading, text: line, keptOriginal: false }
        : { heading, text: step.text, keptOriginal: true };
    }),
  };
}

// ---------------------------------------------------------------------------
// Stored records

const translationKey = (recipeId: number, language: AppLanguage) => `${recipeId}:${language}`;

function storedTranslation(doc: RecipeTranslation): StoredTranslation {
  return {
    language: doc.language,
    sourceLanguage: doc.sourceLanguage ?? null,
    title: doc.title,
    description: doc.description ?? null,
    notes: doc.notes ?? null,
    ingredients: (doc.ingredients ?? []).map((row) => ({
      heading: row.heading ?? null,
      text: row.text,
      name: row.name ?? null,
      qualifiers: row.qualifiers ?? null,
      keptOriginal: row.keptOriginal === true,
    })),
    steps: (doc.steps ?? []).map((step) => ({
      heading: step.heading ?? null,
      text: step.text,
      keptOriginal: step.keptOriginal === true,
    })),
    translatedAt: doc.translatedAt,
  };
}

/** The member's Recipe (Household access applies) and their app language. */
async function loadForMember(req: PayloadRequest, recipeId: number) {
  const active = await requireActiveHouseholdMembership(req);
  const [recipe, membership] = await Promise.all([
    req.payload.findByID({
      collection: "recipes",
      id: recipeId,
      depth: 0,
      overrideAccess: false,
      req,
    }),
    req.payload.findByID({
      collection: "household-memberships",
      id: active.membershipId,
      depth: 0,
      overrideAccess: true,
      req,
    }),
  ]);

  return {
    recipe,
    householdId: Number(active.householdId),
    memberLanguage: isAppLanguage(membership.language) ? membership.language : DEFAULT_APP_LANGUAGE,
  };
}

async function findStored(req: PayloadRequest, recipeId: number, language: AppLanguage) {
  const found = await req.payload.find({
    collection: "recipe-translations",
    where: { key: { equals: translationKey(recipeId, language) } },
    limit: 1,
    depth: 0,
    overrideAccess: false,
    req,
  });

  return found.docs[0] ?? null;
}

function viewOf(
  recipe: Recipe,
  memberLanguage: AppLanguage,
  stored: RecipeTranslation | null,
  configured: boolean,
): RecipeTranslationView {
  const recipeLanguage = normalizeLanguageCode(recipe.language);
  const stale = stored ? stored.sourceHash !== recipeTextHash(recipe) : false;

  return {
    recipeId: recipe.id,
    memberLanguage,
    recipeLanguage,
    canTranslate:
      configured &&
      hasTranslatableText(recipe) &&
      recipeLanguage !== memberLanguage &&
      (!stored || stale),
    translation: stored ? storedTranslation(stored) : null,
    stale,
  };
}

/** What Recipe detail shows the calling member about translation. */
export async function recipeTranslationView(
  req: PayloadRequest,
  recipeId: number,
  { configured }: Pick<RecipeTranslationDeps, "configured"> = { configured: isModelConfigured() },
): Promise<RecipeTranslationView> {
  const { recipe, memberLanguage } = await loadForMember(req, recipeId);
  const stored =
    normalizeLanguageCode(recipe.language) === memberLanguage
      ? null
      : await findStored(req, recipe.id, memberLanguage);

  return viewOf(recipe, memberLanguage, stored, configured);
}

/** Sets the Recipe's original language; no hooks, no content change. */
async function storeRecipeLanguage(req: PayloadRequest, recipe: Recipe, language: string) {
  await req.payload.db.updateOne({
    collection: "recipes",
    id: recipe.id,
    data: { language },
    req,
    returning: false,
  });
  recipe.language = language;
}

/**
 * Translates the Recipe into `language` (default: the member's app
 * language) and stores it, or reuses the stored, fresh translation.
 */
export async function translateRecipe(
  req: PayloadRequest,
  { recipeId, language }: { recipeId: number; language?: AppLanguage },
  deps: RecipeTranslationDeps = defaultRecipeTranslationDeps(),
): Promise<TranslateOutcome> {
  const { recipe, householdId, memberLanguage } = await loadForMember(req, recipeId);
  const target = language ?? memberLanguage;
  const view = async () =>
    viewOf(recipe, memberLanguage, await findStored(req, recipe.id, memberLanguage), deps.configured);

  if (normalizeLanguageCode(recipe.language) === target) {
    return { status: "sameLanguage", view: await view() };
  }

  const existing = await findStored(req, recipe.id, target);
  const hash = recipeTextHash(recipe);

  if (existing && existing.sourceHash === hash) {
    return { status: "reused", view: await view() };
  }
  if (!deps.configured) {
    return { status: "off" };
  }
  if (!hasTranslatableText(recipe)) {
    return { status: "nothingToTranslate" };
  }

  const text = originalText(recipe);
  const started = deps.now();
  let usage: TranslationUsage = { inputTokens: null, outputTokens: null };
  let result: "translated" | "sameLanguage" | "failed" = "failed";
  let error: string | null = null;
  let rows: TranslatedRows | null = null;
  let detected: string | null = null;

  try {
    const called = await deps.callModel({
      modelId: deps.modelId,
      system: SYSTEM_PROMPT,
      prompt: promptText(text, target),
      schema: answerSchema(),
      abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
    usage = called.usage;
    detected = normalizeLanguageCode(called.output.sourceLanguage);

    if (called.output.alreadyInTargetLanguage || detected === target) {
      result = "sameLanguage";
    } else {
      rows = translatedRows(text, called.output);
      result = rows ? "translated" : "failed";
      error = rows ? null : "RowCountMismatch";
    }
  } catch (caught) {
    error = NoObjectGeneratedError.isInstance(caught)
      ? "NoObjectGeneratedError"
      : caught instanceof Error
        ? caught.name
        : "Error";
  }

  deps.log(
    [
      "[recipe-translation]",
      `model=${deps.modelId}`,
      `recipe=${recipe.id}`,
      `from=${detected ?? normalizeLanguageCode(recipe.language) ?? "unknown"}`,
      `to=${target}`,
      `ms=${deps.now() - started}`,
      `result=${result}`,
      ...(error ? [`error=${error}`] : []),
      `ingredients=${text.ingredients.length}`,
      `steps=${text.steps.length}`,
      ...(rows
        ? [
            `keptOriginal=${
              rows.ingredients.filter((row) => row.keptOriginal).length +
              rows.steps.filter((step) => step.keptOriginal).length
            }`,
          ]
        : []),
      `inputTokens=${usage.inputTokens ?? "unknown"}`,
      `outputTokens=${usage.outputTokens ?? "unknown"}`,
    ].join(" "),
  );

  // The detected language is stored for a Recipe saved before Captures
  // stored it; a known language stays.
  if (detected && !normalizeLanguageCode(recipe.language)) {
    await storeRecipeLanguage(req, recipe, result === "sameLanguage" ? target : detected);
  }

  if (result === "sameLanguage") {
    if (normalizeLanguageCode(recipe.language) !== target) {
      // The model says the text is in the target language, though the
      // stored language says otherwise: nothing to store, no action.
      return { status: "sameLanguage", view: { ...(await view()), canTranslate: false } };
    }
    return { status: "sameLanguage", view: await view() };
  }

  if (!rows) {
    return { status: "failed", error: error ?? "Error" };
  }

  const data = {
    household: householdId,
    recipe: recipe.id,
    language: target,
    key: translationKey(recipe.id, target),
    sourceLanguage: detected ?? normalizeLanguageCode(recipe.language),
    ...rows,
    sourceHash: hash,
    model: deps.modelId,
    translatedAt: new Date().toISOString(),
  };

  if (existing) {
    await req.payload.update({
      collection: "recipe-translations",
      id: existing.id,
      data,
      overrideAccess: true,
      req,
    });
  } else {
    try {
      await req.payload.create({ collection: "recipe-translations", data, overrideAccess: true, req });
    } catch (caught) {
      // Another member's request stored it first: keep theirs.
      if (!(await findStored(req, recipe.id, target))) {
        throw caught;
      }
    }
  }

  return { status: "translated", view: await view() };
}

/** Sets the calling member's app language. */
export async function setMemberLanguage(req: PayloadRequest, language: string): Promise<AppLanguage> {
  if (!isAppLanguage(language)) {
    throw new Error("Choose German or English.");
  }

  const active = await requireActiveHouseholdMembership(req);
  await req.payload.update({
    collection: "household-memberships",
    id: active.membershipId,
    data: { language },
    depth: 0,
    // Membership fields are operator-only for direct writes; a member
    // changes only their own language here.
    overrideAccess: true,
    req,
  });

  return language;
}

/** The GraphQL entry for "Translate": member-readable errors. */
export async function translateRecipeRequest(
  req: PayloadRequest,
  recipeId: number,
  deps: RecipeTranslationDeps = defaultRecipeTranslationDeps(),
): Promise<{ status: "translated" | "reused" | "sameLanguage"; state: RecipeTranslationView }> {
  const outcome = await translateRecipe(req, { recipeId }, deps);

  switch (outcome.status) {
    case "off":
      throw new Error(TRANSLATION_MESSAGES.off);
    case "nothingToTranslate":
      throw new Error(TRANSLATION_MESSAGES.nothingToTranslate);
    case "failed":
      throw new Error(TRANSLATION_MESSAGES.failed);
    default:
      return { status: outcome.status, state: outcome.view };
  }
}
