import { google } from "@ai-sdk/google";
import { generateText, NoObjectGeneratedError, Output } from "ai";
import type { PayloadRequest } from "payload";
import { z } from "zod";

import { requireActiveHouseholdMembership } from "../access/household-access";
import {
  DEFAULT_INCLUDE_MODE,
  DEFAULT_VIEW,
  EMPTY_FILTERS,
  libraryHref,
  type LibraryState,
  parseLibraryState,
  TIME_LABELS,
  VIEW_LABELS,
  VIEW_ORDER,
} from "../components/library/library-state";
import { isModelConfigured, MODEL_MAX_RETRIES, modelId } from "../extraction/models";
import { type IngredientCatalog, loadIngredientCatalog } from "../ingredients/catalog";
import { mapIngredientName } from "../ingredients/ingredient-mapping";
import {
  defaultIngredientPickDeps,
  type IngredientPickDeps,
  pickIngredients,
} from "../ingredients/ingredient-model-pick";
import { foldText } from "./ingredient-filter";
import { listRecipeFolders } from "./recipe-folders";
import { type RecipeLibraryFacets, searchRecipeLibrary } from "./recipe-library-search";
import { VOICE_MAX_AUDIO_BYTES, voiceAudioType } from "./voice-filter-limits";
import { takeVoiceFilterRequest } from "./voice-filter-rate-limit";
import { memberMessage } from "../i18n/server-messages";

/**
 * Voice filter: a member speaks ("Zeig mir indische Rezepte unter fünfzig
 * Minuten von Cookidoo") and the Recipe library filters apply.
 *
 * Interface:
 * - `voiceFilterRequest(req, args)`: the GraphQL entry. Checks member auth,
 *   the feature switch, the audio size cap and the per-member rate limit,
 *   reads the Household's allowed values from the library facets, and
 *   returns the new filter set as a library URL query string.
 * - `readVoiceFilter(input, deps)`: one Gemini call with native audio
 *   input and structured output → applied (new filter set, heard
 *   sentence), nothingUnderstood, failed, or off. Never throws.
 * - `applyVoiceAnswer(answer, active, options)`: THE mapping from the model
 *   answer to the library filter state. Drops every value not in the
 *   allowed lists.
 *
 * Filter kinds are entries of `VOICE_FACETS`. A new kind is one more entry
 * there; the prompt, the answer schema and the mapping follow from the
 * list. The Recipe folder is a single-value kind: its values are the
 * Household's folder ids, its labels the folder names.
 *
 * Foods ("ich habe Spitzkohl und Sojasoße", "ohne Koriander") come back as
 * free-text names, not as catalog values: the catalog is too large for the
 * answer schema. `resolveVoiceFoods` maps each name with the exact alias
 * mapping, then one model pick (high confidence only) for the rest, and
 * sets the library's include and exclude Ingredient filters. An included
 * name with no match goes into the search text; an excluded one stays a
 * free-text exclude term. The `includeMode` kind says how several included
 * foods combine: ANY (the default, "ich habe X, Y und Z") ranks Recipes
 * that use more of them first; ALL ("nur Rezepte, die alles enthalten")
 * keeps only Recipes that use every one.
 *
 * Off when GOOGLE_GENERATIVE_AI_API_KEY is unset. The model is
 * `modelId("voice")` (GEMINI_VOICE_MODEL).
 */

type VoiceOption = { value: string; label: string };

/** LibraryState keys that hold a list of values. */
type ListKey = {
  [K in keyof LibraryState]: LibraryState[K] extends string[] ? K : never;
}[keyof LibraryState];

/** What the voice filter offers the model: library facets and Recipe folders. */
export type VoiceFilterSources = {
  facets: RecipeLibraryFacets;
  folders: { id: number; name: string }[];
};

type VoiceFacet = {
  /** Description for the model: what the filter means and how it combines. */
  meaning: string;
  options: (sources: VoiceFilterSources) => VoiceOption[];
} & (
  | { key: ListKey; many: true }
  | { key: "view" | "totalTime" | "includeMode"; many: false; empty: string | null }
  | { key: "folder"; many: false; empty: null }
);

/** A single-value kind's state value: the folder id is a number. */
function singleValue(key: VoiceFacet["key"], value: string): unknown {
  return key === "folder" ? Number(value) : value;
}

const facetOptions = (options: { value: string; label: string }[]): VoiceOption[] =>
  options.map(({ value, label }) => ({ value, label }));

/**
 * The filter kinds a member can set by voice, in the library's URL state
 * shape (`LibraryState`). Add a new kind here.
 */
export const VOICE_FACETS: VoiceFacet[] = [
  {
    key: "view",
    many: false,
    empty: DEFAULT_VIEW,
    meaning:
      "Which list to show. TRY is the Try queue (recipes saved to try, not cooked yet; 'zum Ausprobieren', 'noch nicht gekocht'). null means all Recipes.",
    options: () => VIEW_ORDER.map((view) => ({ value: view, label: VIEW_LABELS[view] })),
  },
  {
    key: "totalTime",
    many: false,
    empty: null,
    meaning:
      "One total time limit. For a spoken limit pick the longest range whose upper end is at or below it: 'under 50 minutes' → LE45, 'unter einer Stunde' → LE60, 'unter 20 Minuten' → LE15; below 15 minutes → LE15. GT60 is 'more than an hour'. null means no limit.",
    options: () =>
      (Object.keys(TIME_LABELS) as (keyof typeof TIME_LABELS)[]).map((range) => ({
        value: range,
        label: TIME_LABELS[range],
      })),
  },
  {
    key: "cuisines",
    many: true,
    meaning: "Cuisines; a Recipe matches any selected cuisine.",
    options: ({ facets }) => facetOptions(facets.cuisines),
  },
  {
    key: "courses",
    many: true,
    meaning: "Courses such as main course or dessert; a Recipe matches any selected course.",
    options: ({ facets }) => facetOptions(facets.courses),
  },
  {
    key: "occasions",
    many: true,
    meaning: "Occasions in the household's week (weekday, weekend, dinner party); a Recipe matches any selected Occasion.",
    options: ({ facets }) => facetOptions(facets.occasions),
  },
  {
    key: "diets",
    many: true,
    meaning: "Diets such as vegetarian or vegan; a Recipe must carry every selected diet.",
    options: ({ facets }) => facetOptions(facets.diets),
  },
  {
    key: "sources",
    many: true,
    meaning:
      "Source kinds: where the recipe comes from (Cookidoo is the Thermomix platform, Instagram, a website, a photo or book). A Recipe matches any selected Source kind.",
    options: ({ facets }) => facetOptions(facets.sources),
  },
  {
    key: "tags",
    many: true,
    meaning: "Tags; a Recipe must carry every selected tag. Use a tag only when the member names it or a clear translation of it.",
    options: ({ facets }) => facetOptions(facets.tags),
  },
  {
    key: "includeMode",
    many: false,
    empty: DEFAULT_INCLUDE_MODE,
    meaning:
      "How several included foods combine. ANY: Recipes that use at least one of them, those that use the most first; set it when the member lists foods they have ('ich habe X, Y und Z', 'I have X, Y and Z'). ALL: only Recipes that use every included food ('nur Rezepte, die alles enthalten', 'must contain all', 'mit allem davon'). Otherwise keep the current value; null means ANY.",
    options: () => [
      { value: "ANY", label: "Any of the foods, the most first" },
      { value: "ALL", label: "Must contain all foods" },
    ],
  },
  {
    key: "folder",
    many: false,
    empty: null,
    meaning:
      "One Recipe folder of the household, such as Kids ('zeig mir den Kinder-Ordner', 'show the Kids folder'). Match the spoken name to a listed folder name, also across German and English ('Kinder' → Kids). null means no folder ('remove the folder', 'Ordner entfernen').",
    options: ({ folders }) =>
      folders.map((folder) => ({ value: String(folder.id), label: folder.name })),
  },
];

/** Allowed values per filter kind, as the Household's library offers them. */
export type VoiceFilterOptions = Partial<Record<VoiceFacet["key"], VoiceOption[]>>;

export function voiceFilterOptions(sources: VoiceFilterSources): VoiceFilterOptions {
  return Object.fromEntries(VOICE_FACETS.map((facet) => [facet.key, facet.options(sources)]));
}

/** The model's answer: the complete new filter set, not a change list. */
export type VoiceAnswer = {
  heard: string;
  understood: boolean;
  startOver: boolean;
  filters: Partial<Record<VoiceFacet["key"], string[] | string | null>>;
  /** The complete new food lists, as spoken; absent in older answers. */
  foods?: { include: string[]; exclude: string[] };
  text: string;
};

function answerSchema() {
  const filterFields = Object.fromEntries(
    VOICE_FACETS.map((facet) => [
      facet.key,
      facet.many
        ? z.array(z.string()).describe(`${facet.meaning} Values from the "${facet.key}" list only.`)
        : z.string().nullable().describe(`${facet.meaning} A value from the "${facet.key}" list, or null.`),
    ]),
  );

  return z.object({
    heard: z.string().describe("The spoken sentence, word for word, in the spoken language."),
    understood: z
      .boolean()
      .describe("False when the recording holds no request about recipes or filters (silence, noise, other talk)."),
    startOver: z
      .boolean()
      .describe("True when the member wants to drop all current filters ('clear all', 'alles zurücksetzen', 'start over')."),
    filters: z.object(filterFields).describe("The complete new filter set after the request."),
    foods: z
      .object({
        include: z
          .array(z.string())
          .describe("Foods the Recipes should use ('ich habe X', 'mit X', 'with X'): one short food name each, in the spoken form. How several combine is includeMode."),
        exclude: z
          .array(z.string())
          .describe("Foods the Recipes must not use ('ohne X', 'without X', 'no X'): one short food name each, in the spoken form."),
      })
      .describe("The complete new food lists after the request; start from the current includeIngredients and excludeIngredients."),
    text: z
      .string()
      .describe("Search words for what matches no listed value and is no food, such as a dish; else the current search text; '' for none."),
  });
}

const SYSTEM_PROMPT = `You turn a spoken request into Recipe library filters for a household recipe app. The member speaks German or English.
1. Write the sentence you hear into "heard", word for word, in the spoken language.
2. Return the complete new filter set: start from the current filters and apply the request.
   - A follow-up refines: "only vegetarian" / "nur vegetarisch" sets that filter and keeps the other filters.
   - "remove Cookidoo" / "ohne Cookidoo" / "nimm Cookidoo raus" removes that value and keeps the rest.
   - "only X" / "nur X" for a filter that already has values replaces that filter's values with X.
   - "clear all" / "alle Filter löschen" / "start over": set startOver to true and return empty filters, view null, text "".
   - A new request for the same filter kind (another cuisine) replaces that kind's values.
3. Use only the listed values, written exactly as the value before " = ". Map synonyms and translations ("indisch" → the Indian cuisine, "Nachtisch" → dessert, "Thermomix" → Cookidoo). Never invent a value.
4. Foods (ingredients such as "Spitzkohl", "Kichererbsen", "soy sauce") go into "foods": "include" for foods the member has or wants ("ich habe X, Y und Z", "mit X"), "exclude" for "ohne X" / "without X". One food per entry, in the spoken form ("Reisbandnudeln", not "Reisbandnudel"). Return the complete new lists: keep current foods unless the member removes them ("nimm die Sojasoße raus", "remove soy sauce" drops it from the list). Set the includeMode filter for how several foods combine: ANY for "ich habe X, Y und Z", ALL for "nur Rezepte, die alles enthalten" / "must contain all".
5. Words that name a dish ("Lasagne", "Curry") and match no listed value go into "text" as short search words, as spoken. Otherwise "text" keeps the current search text. Do not put foods, filler words ("recipes", "show me", "Rezepte", "ich habe") or words you mapped to a filter into "text".
6. If the recording holds no request about recipes or filters, set understood to false and return the current filters unchanged.`;

function promptText(
  active: LibraryState,
  options: VoiceFilterOptions,
  foodLabel: (term: string) => string = (term) => term,
): string {
  const current = Object.fromEntries([
    ...VOICE_FACETS.map((facet) => [
      facet.key,
      facet.many
        ? active[facet.key]
        : active[facet.key] === facet.empty || active[facet.key] === null
          ? null
          : String(active[facet.key]),
    ]),
    ["includeIngredients", active.includeIngredients.map(foodLabel)],
    ["excludeIngredients", active.excludeIngredients.map(foodLabel)],
    ["text", active.text],
  ]);
  const lists = VOICE_FACETS.map((facet) => {
    const values = options[facet.key] ?? [];
    return `${facet.key}: ${
      values.length > 0
        ? values.map((option) => `${option.value} = ${option.label}`).join("; ")
        : "(no values in this library)"
    }`;
  });

  return [
    `Current filters:\n${JSON.stringify(current)}`,
    `Allowed values per filter (value = label):\n${lists.join("\n")}`,
    "Apply the spoken request in the recording.",
  ].join("\n\n");
}

/** A listed value: exact, else the same value or label ignoring case and accents. */
function matchOption(raw: string, options: VoiceOption[]): string | null {
  const exact = options.find((option) => option.value === raw);
  if (exact) {
    return exact.value;
  }
  const folded = foldText(raw);
  return (
    options.find((option) => foldText(option.value) === folded || foldText(option.label) === folded)
      ?.value ?? null
  );
}

export type VoiceFilterOutcome =
  | { status: "applied"; heard: string; filters: LibraryState; dropped: number }
  | { status: "nothingUnderstood"; heard: string | null; dropped: number };

/**
 * THE mapping from the model answer to the library filter state.
 *
 * - Starts from the active set (or the empty set on "start over"), so
 *   filters without a voice kind (dish type, ingredients, image) stay.
 * - Each voice kind takes the answer's values that are in the allowed
 *   list; any other value is dropped. A single value that is not allowed
 *   keeps the active value.
 * - A changed view resets the sort to the view's default, as a tap does.
 * - Nothing understood: the model says so, or every value was dropped and
 *   nothing changed. Then the active set stays as it is.
 */
export function applyVoiceAnswer(
  answer: VoiceAnswer,
  active: LibraryState,
  options: VoiceFilterOptions,
  foods: ResolvedFoods | null = null,
): VoiceFilterOutcome {
  const heard = answer.heard?.trim() || null;

  if (!answer.understood) {
    return { status: "nothingUnderstood", heard, dropped: 0 };
  }

  const base: LibraryState = answer.startOver
    ? { ...active, ...EMPTY_FILTERS, view: DEFAULT_VIEW, text: "", sort: null }
    : active;
  const next: LibraryState = { ...base };
  const writable = next as Record<VoiceFacet["key"], unknown>;
  let dropped = 0;

  for (const facet of VOICE_FACETS) {
    const allowed = options[facet.key] ?? [];
    const raw = answer.filters?.[facet.key];

    if (facet.many) {
      const values = (Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : []).filter(
        (value): value is string => typeof value === "string" && value.trim() !== "",
      );
      const kept = values.flatMap((value) => matchOption(value, allowed) ?? []);
      dropped += values.length - kept.length;
      writable[facet.key] = [...new Set(kept)];
      continue;
    }

    if (raw === null || raw === undefined || raw === "") {
      writable[facet.key] = facet.empty;
      continue;
    }

    const value = typeof raw === "string" ? matchOption(raw, allowed) : null;
    if (value) {
      writable[facet.key] = singleValue(facet.key, value);
    } else {
      dropped += 1;
    }
  }

  next.text = typeof answer.text === "string" ? answer.text.trim() : base.text;

  if (foods) {
    next.includeIngredients = foods.include;
    next.excludeIngredients = foods.exclude;
    next.text = [next.text, ...foods.text].filter(Boolean).join(" ");
  }

  if (next.view !== active.view) {
    next.sort = null;
  }

  if (dropped > 0 && libraryHref(next) === libraryHref(active)) {
    return { status: "nothingUnderstood", heard, dropped };
  }

  return { status: "applied", heard: heard ?? "", filters: next, dropped };
}

/** Food names resolved to library Ingredient filter terms. */
export type ResolvedFoods = {
  /** Include terms: catalog Ingredient ids (or kept free-text terms). */
  include: string[];
  /** Exclude terms: ids, or free text when no Ingredient matched. */
  exclude: string[];
  /** Included names with no Ingredient: they go into the search text. */
  text: string[];
};

/** Plural endings the model may drop ("Reisbandnudel" for "Reisbandnudeln"). */
const PLURAL_ENDINGS = ["n", "en", "e", "s", "es"];

/**
 * A spoken food name through the exact alias mapping; when that misses, the
 * name with a plural ending, which still must be an approved alias.
 */
function mapSpokenFood(catalog: IngredientCatalog, name: string) {
  const mapped = mapIngredientName(catalog.index, name);

  if (mapped !== null) {
    return mapped;
  }

  for (const ending of PLURAL_ENDINGS) {
    const plural = mapIngredientName(catalog.index, `${name}${ending}`);

    if (plural !== null) {
      return plural;
    }
  }

  return null;
}

/**
 * THE mapping from spoken food names to Ingredient filter terms: the exact
 * alias mapping (German, English, Italian) first, then ONE model pick for
 * the names left, of which only high-confidence picks count. A name equal
 * to an active free-text term keeps that term. Null when the answer has no
 * food lists or no catalog is given (the active lists then stay).
 */
export async function resolveVoiceFoods(
  foods: VoiceAnswer["foods"],
  active: LibraryState,
  catalog: IngredientCatalog | undefined,
  pick: IngredientPickDeps | undefined,
): Promise<ResolvedFoods | null> {
  if (!foods || !catalog) {
    return null;
  }

  const clean = (names: unknown): string[] => [
    ...new Set(
      (Array.isArray(names) ? names : [])
        .filter((name): name is string => typeof name === "string")
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  ];
  const include = clean(foods.include);
  const exclude = clean(foods.exclude);
  const freeText = [...active.includeIngredients, ...active.excludeIngredients].filter(
    (term) => !/^\d+$/.test(term),
  );
  const terms = new Map<string, string>();
  const open: string[] = [];

  for (const name of [...include, ...exclude]) {
    const mapped = mapSpokenFood(catalog, name);
    const kept = freeText.find((term) => foldText(term) === foldText(name));

    if (mapped !== null) {
      terms.set(name, String(mapped));
    } else if (kept) {
      terms.set(name, kept);
    } else if (!open.includes(name)) {
      open.push(name);
    }
  }

  if (open.length > 0 && pick) {
    const read = await pickIngredients(
      open.map((name) => ({ name, original: name })),
      catalog,
      pick,
    );

    if (read.status === "picked") {
      for (const { line, outcome } of read.picks) {
        if (outcome.kind === "map") {
          terms.set(open[line], String(outcome.ingredient.id));
        }
      }
    }
  }

  const unique = (values: string[]) => [...new Set(values)];

  return {
    include: unique(include.flatMap((name) => terms.get(name) ?? [])),
    exclude: unique(exclude.map((name) => terms.get(name) ?? name)),
    text: include.filter((name) => !terms.has(name)),
  };
}

export type VoiceUsage = { inputTokens: number | null; outputTokens: number | null };

/** The model seam: one call with the audio and the prompt. */
export type VoiceModelCall = (input: {
  modelId: string;
  audio: Uint8Array;
  mediaType: string;
  system: string;
  prompt: string;
  schema: ReturnType<typeof answerSchema>;
  abortSignal: AbortSignal;
}) => Promise<{ output: VoiceAnswer; usage: VoiceUsage }>;

export type VoiceFilterDeps = {
  configured: boolean;
  modelId: string;
  callModel: VoiceModelCall;
  log: (line: string) => void;
  now: () => number;
  /** The Ingredient model pick for food names the aliases miss; absent: none. */
  ingredientPick?: IngredientPickDeps;
};

export function defaultVoiceFilterDeps(): VoiceFilterDeps {
  return {
    configured: isModelConfigured(),
    modelId: modelId("voice"),
    ingredientPick: defaultIngredientPickDeps(),
    callModel: callGemini,
    log: (line) => console.info(line),
    now: () => Date.now(),
  };
}

/** Retries back off 2, 4, 8 s; a member waits at most this long. */
const CALL_TIMEOUT_MS = 45_000;

const callGemini: VoiceModelCall = async ({ modelId, audio, mediaType, system, prompt, schema, abortSignal }) => {
  const result = await generateText({
    model: google(modelId),
    output: Output.object({ schema }),
    system,
    messages: [
      {
        role: "user",
        content: [
          { type: "file", data: audio, mediaType },
          { type: "text", text: prompt },
        ],
      },
    ],
    maxRetries: MODEL_MAX_RETRIES,
    abortSignal,
  });

  return {
    output: result.output as VoiceAnswer,
    usage: {
      inputTokens: result.usage.inputTokens ?? null,
      outputTokens: result.usage.outputTokens ?? null,
    },
  };
};

export type VoiceFilterRead =
  | VoiceFilterOutcome
  | { status: "failed"; error: string }
  | { status: "off" };

export type VoiceFilterInput = {
  audio: Uint8Array;
  /** The recorder's type, e.g. `audio/mp4;codecs=mp4a.40.2`. */
  mimeType: string;
  active: LibraryState;
  options: VoiceFilterOptions;
  /** The Ingredient catalog for spoken foods; absent: foods are not mapped. */
  catalog?: IngredientCatalog;
};

/**
 * One voice filter read. Never throws. Logs one line per call: model,
 * audio bytes, duration, result, dropped values, token usage. No audio,
 * no heard text, no key.
 */
export async function readVoiceFilter(
  input: VoiceFilterInput,
  deps: VoiceFilterDeps = defaultVoiceFilterDeps(),
): Promise<VoiceFilterRead> {
  if (!deps.configured) {
    return { status: "off" };
  }

  const started = deps.now();
  let usage: VoiceUsage = { inputTokens: null, outputTokens: null };
  let read: VoiceFilterRead;

  try {
    const called = await deps.callModel({
      modelId: deps.modelId,
      audio: input.audio,
      mediaType: voiceAudioType(input.mimeType) ?? input.mimeType,
      system: SYSTEM_PROMPT,
      prompt: promptText(input.active, input.options, (term) =>
        /^\d+$/.test(term) ? (input.catalog?.byId.get(term)?.labelEn ?? term) : term,
      ),
      schema: answerSchema(),
      abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
    usage = called.usage;
    const foods = await resolveVoiceFoods(
      called.output.foods,
      called.output.startOver
        ? { ...input.active, includeIngredients: [], excludeIngredients: [] }
        : input.active,
      input.catalog,
      deps.ingredientPick,
    );
    read = applyVoiceAnswer(called.output, input.active, input.options, foods);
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

  deps.log(
    [
      "[voice-filter]",
      `model=${deps.modelId}`,
      `bytes=${input.audio.byteLength}`,
      `ms=${deps.now() - started}`,
      `result=${read.status}`,
      ...(read.status === "failed" ? [`error=${read.error}`] : []),
      ...("dropped" in read ? [`dropped=${read.dropped}`] : []),
      `inputTokens=${usage.inputTokens ?? "unknown"}`,
      `outputTokens=${usage.outputTokens ?? "unknown"}`,
    ].join(" "),
  );

  return read;
}

export const VOICE_FILTER_MESSAGES = {
  off: memberMessage("voiceFilter.off"),
  empty: memberMessage("voiceFilter.empty"),
  tooLarge: memberMessage("voiceFilter.tooLarge"),
  unsupportedType: memberMessage("voiceFilter.unsupportedType"),
  rateLimited: memberMessage("voiceFilter.rateLimited"),
  failed: memberMessage("voiceFilter.failed"),
} as const;

export type VoiceFilterArgs = {
  /** The recording, base64. */
  audio: string;
  mimeType: string;
  /** The library's current URL query, e.g. `cuisine=indian&time=45`. */
  filters: string;
};

export type VoiceFilterResponse = {
  status: "applied" | "nothingUnderstood";
  heard: string | null;
  /** The new library URL query (without `?`); null when nothing changed. */
  filters: string | null;
};

/** Upper bound of the base64 length for VOICE_MAX_AUDIO_BYTES. */
const MAX_BASE64_LENGTH = Math.ceil(VOICE_MAX_AUDIO_BYTES / 3) * 4;

export function libraryQuery(state: LibraryState): string {
  return libraryHref(state).split("?")[1] ?? "";
}

/**
 * The GraphQL entry. Throws member-readable errors: not a member, off,
 * empty, too large, unsupported type, rate limited, failed.
 */
export async function voiceFilterRequest(
  req: PayloadRequest,
  args: VoiceFilterArgs,
  deps: VoiceFilterDeps = defaultVoiceFilterDeps(),
): Promise<VoiceFilterResponse> {
  const member = await requireActiveHouseholdMembership(req);

  if (!deps.configured) {
    throw new Error(VOICE_FILTER_MESSAGES.off);
  }
  if (args.audio.length > MAX_BASE64_LENGTH) {
    throw new Error(VOICE_FILTER_MESSAGES.tooLarge);
  }
  if (!voiceAudioType(args.mimeType)) {
    throw new Error(VOICE_FILTER_MESSAGES.unsupportedType);
  }

  const audio = new Uint8Array(Buffer.from(args.audio, "base64"));

  if (audio.byteLength === 0) {
    throw new Error(VOICE_FILTER_MESSAGES.empty);
  }
  if (audio.byteLength > VOICE_MAX_AUDIO_BYTES) {
    throw new Error(VOICE_FILTER_MESSAGES.tooLarge);
  }
  if (!takeVoiceFilterRequest(String(member.membershipId))) {
    throw new Error(VOICE_FILTER_MESSAGES.rateLimited);
  }

  const active = parseLibraryState(new URLSearchParams(args.filters));
  const [{ facets }, folders, catalog] = await Promise.all([
    searchRecipeLibrary(req, { view: "all" }, { limit: 0 }),
    listRecipeFolders(req),
    loadIngredientCatalog(req.payload, req),
  ]);
  const read = await readVoiceFilter(
    {
      audio,
      mimeType: args.mimeType,
      active,
      options: voiceFilterOptions({ facets, folders }),
      catalog,
    },
    deps,
  );

  if (read.status === "off") {
    throw new Error(VOICE_FILTER_MESSAGES.off);
  }
  if (read.status === "failed") {
    throw new Error(VOICE_FILTER_MESSAGES.failed);
  }

  return read.status === "applied"
    ? { status: "applied", heard: read.heard, filters: libraryQuery(read.filters) }
    : { status: "nothingUnderstood", heard: read.heard, filters: null };
}
