import { memberMessage } from "../i18n/server-messages";
import { readFile } from "node:fs/promises";

import { google } from "@ai-sdk/google";
import { generateText, NoObjectGeneratedError, Output, uploadFile } from "ai";
import { z } from "zod";

import { localVideoPath, LOCAL_VIDEO_ROUTE } from "../media/video-storage";
import {
  normalizeRecipeContent,
  RECIPE_DIFFICULTIES,
  type PartialRecipeContent,
  type RecipeContent,
} from "../recipes/recipe-content";
import { applyEstimates, normalizeEstimates, type RecipeEstimates } from "../recipes/recipe-estimates";
import { recipeContentGapWarnings } from "../recipes/recipe-savability";
import { CAPTION_HOLDS_NO_RECIPE_WARNING } from "./adapters/instagram";
import type { RecipeExtraction } from "./index";
import {
  classificationFields,
  CLASSIFICATION_RULES,
  cleanTags,
  dietsFromConflicts,
  ESTIMATE_RULES,
  firstOfGroupHeadings,
  keptModelWarnings,
  modelWarningsField,
  NO_RECIPE_RECOGNIZED_WARNING,
} from "./llm";
import { MODEL_MAX_RETRIES, modelId } from "./models";
import { isVideoReadConfigured, VIDEO_READ_LIMITS, VIDEO_READ_WARNING } from "./video-read-rule";

export {
  isVideoReadConfigured,
  videoReadDecision,
  VIDEO_READ_LIMITS,
  VIDEO_READ_WARNING,
} from "./video-read-rule";

/**
 * Video reader: reads a Recipe from a Stored video with Gemini's native
 * video input (picture, on-screen text and sound in one call), through the
 * AI SDK Google provider.
 *
 * Interface: `readRecipeFromVideo(video, context)` → found (draft content
 * in the shared recipe schema), nothingFound, failed, or off. It never
 * throws. `mergeVideoRead` merges a found result into the caption result.
 * When to read is decided by `videoReadDecision` (./video-read-rule.ts).
 *
 * Input path: the MP4 is uploaded through the Gemini Files API
 * (`uploadFile` with `google.files()`), 2 GB per file, files expire after
 * 48 hours. A public URL is limited to 15 MB per file and inline data to
 * a 20 MB request, too small for 10-20 MB reels (limit 80 MB).
 *
 * Off when GOOGLE_GENERATIVE_AI_API_KEY is unset. Use a paid-tier key: the
 * free tier lets Google use the content to improve its products.
 */
export const VIDEO_READ_METHOD = "video-assisted";

/** The video model (./models.ts); override with GEMINI_VIDEO_MODEL. */
export const VIDEO_MODEL_ID = modelId("video");

/** Upload, processing and the model call together. */
const READ_TIMEOUT_MS = 180_000;
const MAX_VIDEO_BYTES = 80_000_000;

const nullableString = z.string().nullable();
const nullableNumber = z.number().nullable();

const INGREDIENT_EVIDENCE = ["spoken", "onscreen", "caption", "seen"] as const;

const VideoRecipeSchema = z.object({
  isRecipe: z
    .boolean()
    .describe("False when the video and caption give no ingredients and no steps, e.g. music and pictures only."),
  title: nullableString.describe("Short dish name in the language of the video."),
  description: nullableString,
  servings: nullableNumber.describe("Only when said, shown as text, or in the caption."),
  prepTimeMinutes: nullableNumber.describe("Only when said, shown as text, or in the caption."),
  cookTimeMinutes: nullableNumber.describe("Only when said, shown as text, or in the caption."),
  totalTimeMinutes: nullableNumber.describe("Only when said, shown as text, or in the caption."),
  ingredients: z.array(
    z.object({
      heading: nullableString,
      original: z
        .string()
        .describe("The ingredient as said or shown, e.g. '200 g Mehl'; for a 'seen' ingredient only its name."),
      quantity: nullableNumber.describe("Only when said or shown as text; else null."),
      quantityMax: nullableNumber,
      unit: nullableString.describe("Only when said or shown as text; else null."),
      name: nullableString,
      qualifiers: nullableString,
      evidence: z
        .enum(INGREDIENT_EVIDENCE)
        .describe("spoken: said aloud; onscreen: shown as text; caption: in the caption; seen: only visible."),
    }),
  ),
  steps: z.array(z.object({ heading: nullableString, text: z.string() })),
  ...classificationFields,
  difficulty: z
    .enum(RECIPE_DIFFICULTIES)
    .nullable()
    .describe("Only when said, shown as text, or in the caption; else null and estimate it in estimates."),
  warnings: modelWarningsField,
});

export type VideoRecipeOutput = z.infer<typeof VideoRecipeSchema>;

const SYSTEM_PROMPT = `You read cooking recipes from short cooking videos (Instagram reels) for a household recipe library. You get the video with its sound, and the post's caption or the recipe text already known.
Read the spoken words and the text shown on screen (overlays, burned-in captions, labels). Use what is clearly visible only to name ingredients.
The video is usually in German or English. Write the title, ingredient lines and steps in the language of the video. Write warnings in English (the app's language).
Ingredients:
- List an ingredient only when it is said, shown as text, in the caption, or clearly visible. Never invent an ingredient.
- Set evidence to how you know it: spoken, onscreen, caption, or seen (only visible).
- Give an amount (quantity, unit) only when it was said, shown as text, or is in the caption. Otherwise leave quantity and unit null. Never estimate an amount from what a pour, a spoon or a bowl looks like.
Steps: short steps in the order of the video, from what is said, shown as text, or clearly done on screen. Do not add steps that the video does not show or say.
Times, servings and difficulty in their own fields only when said, shown as text, or in the caption; otherwise leave them null and put good-sense guesses for them in "estimates" (rules below).
If the video has no speech about the recipe and no recipe text on screen (for example music and cooking pictures only), and the caption has no recipe either, set isRecipe to false and leave the lists empty, but still give a dish name as title when one is recognizable.
${CLASSIFICATION_RULES}
${ESTIMATE_RULES}`;

export type StoredVideoInput = {
  /** Public URL of the Stored video (or `/videos/<name>` for local disk). */
  url: string;
  bytes: number | null;
  durationSeconds: number | null;
};

export type VideoReadContext = {
  /** The post's caption, when known. */
  caption?: string | null;
  /** What the draft or Recipe already holds (title, ingredient lines, steps). */
  knownText?: string | null;
};

export type VideoReadUsage = { inputTokens: number | null; outputTokens: number | null };

/** Found: content in the shared recipe schema, estimates kept apart. */
export type VideoRecipe = {
  content: PartialRecipeContent;
  estimates: RecipeEstimates;
  warnings: string[];
};

export type VideoRead =
  | { status: "found"; recipe: VideoRecipe }
  | { status: "nothingFound"; title: string | null }
  | { status: "failed"; error: string }
  | { status: "off" };

/** The model seam: one call with the video bytes and the prompt. */
export type VideoModelCall = (input: {
  modelId: string;
  video: Uint8Array;
  durationSeconds: number | null;
  system: string;
  prompt: string;
  abortSignal: AbortSignal;
}) => Promise<{ output: VideoRecipeOutput; usage: VideoReadUsage }>;

export type VideoReaderDeps = {
  configured: boolean;
  modelId: string;
  loadVideo: (video: StoredVideoInput, abortSignal: AbortSignal) => Promise<Uint8Array>;
  callModel: VideoModelCall;
  log: (line: string) => void;
  now: () => number;
};

export function defaultVideoReaderDeps(): VideoReaderDeps {
  return {
    configured: isVideoReadConfigured(),
    modelId: VIDEO_MODEL_ID,
    loadVideo: loadStoredVideo,
    callModel: callGemini,
    log: (line) => console.info(line),
    now: () => Date.now(),
  };
}

/** Reads the Stored video's bytes: local disk or the public storage URL. */
async function loadStoredVideo(video: StoredVideoInput, abortSignal: AbortSignal): Promise<Uint8Array> {
  if (video.url.startsWith(`${LOCAL_VIDEO_ROUTE}/`)) {
    const file = localVideoPath(`videos/${video.url.slice(LOCAL_VIDEO_ROUTE.length + 1)}`);
    if (!file) {
      throw new Error("Invalid local video URL.");
    }
    return new Uint8Array(await readFile(file));
  }

  const response = await fetch(video.url, { signal: abortSignal });

  if (!response.ok) {
    throw new Error(`Stored video HTTP ${response.status}.`);
  }

  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > MAX_VIDEO_BYTES) {
    throw new Error("The Stored video is larger than 80 MB.");
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > MAX_VIDEO_BYTES) {
    throw new Error("The Stored video is larger than 80 MB.");
  }
  return bytes;
}

/** Files API upload, then one structured-output call on the uploaded file. */
const callGemini: VideoModelCall = async ({ modelId, video, system, prompt, abortSignal }) => {
  const { providerReference } = await uploadFile({
    api: google.files(),
    data: video,
    mediaType: "video/mp4",
    providerOptions: { google: { displayName: "foodorio-stored-video", pollTimeoutMs: 120_000 } },
    abortSignal,
  });
  const result = await generateText({
    model: google(modelId),
    output: Output.object({ schema: VideoRecipeSchema }),
    system,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "file",
            data: providerReference,
            mediaType: "video/mp4",
            providerOptions: {
              google: {
                // High resolution reads small overlay text; ~300 tokens per second.
                mediaResolution: { level: "MEDIA_RESOLUTION_HIGH" },
                // Hard cost cap: never more than the first 3 minutes.
                videoMetadata: { endOffset: `${VIDEO_READ_LIMITS.maxDurationSeconds}s` },
              },
            },
          },
          { type: "text", text: prompt },
        ],
      },
    ],
    // Gemini answers 503 "high demand" in short spikes; the first real
    // test hit two in a row. Retries back off 2, 4, 8 s; the file stays uploaded.
    maxRetries: MODEL_MAX_RETRIES,
    abortSignal,
  });

  return {
    output: result.output,
    usage: {
      inputTokens: result.usage.inputTokens ?? null,
      outputTokens: result.usage.outputTokens ?? null,
    },
  };
};

function promptText(context: VideoReadContext): string {
  return [
    context.caption?.trim() ? `Caption of the post:\n${context.caption.trim().slice(0, 4_000)}` : null,
    context.knownText?.trim() ? `Already known from the caption:\n${context.knownText.trim().slice(0, 4_000)}` : null,
    "Read the recipe from the video.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Model output → draft content. An ingredient only seen has no amount, whatever the model said. */
function toVideoRecipe(output: VideoRecipeOutput): VideoRecipe {
  const { isRecipe, warnings, course, cuisine, dietConflicts, occasion, estimates, tags, ...stated } = output;
  void isRecipe;
  let seenOnly = 0;
  const ingredients = output.ingredients.map(({ evidence, ...ingredient }) => {
    if (evidence !== "seen") {
      return ingredient;
    }
    seenOnly += 1;
    return {
      ...ingredient,
      original: ingredient.name?.trim() || ingredient.original,
      quantity: null,
      quantityMax: null,
      unit: null,
    };
  });

  return {
    content: {
      ...stated,
      ingredients: firstOfGroupHeadings(ingredients),
      steps: firstOfGroupHeadings(output.steps),
      tags: cleanTags(tags),
    },
    estimates: normalizeEstimates({
      ...estimates,
      course,
      cuisine,
      diets: dietsFromConflicts(dietConflicts, output.ingredients.length),
      occasion,
    }),
    warnings: [
      ...(seenOnly > 0
        ? [
            seenOnly === 1
              ? memberMessage("video.seenOnlyOne")
              : memberMessage("video.seenOnlyMany", { number: seenOnly }),
          ]
        : []),
      ...keptModelWarnings(warnings),
    ],
  };
}

/**
 * Reads a Recipe from a Stored video. Never throws. Logs one line per read:
 * model, video seconds, bytes, duration, result, token usage. No key, no
 * content.
 */
export async function readRecipeFromVideo(
  video: StoredVideoInput,
  context: VideoReadContext,
  deps: VideoReaderDeps = defaultVideoReaderDeps(),
): Promise<VideoRead> {
  if (!deps.configured) {
    return { status: "off" };
  }

  const started = deps.now();
  let usage: VideoReadUsage = { inputTokens: null, outputTokens: null };
  let read: VideoRead;

  try {
    const abortSignal = AbortSignal.timeout(READ_TIMEOUT_MS);
    const bytes = await deps.loadVideo(video, abortSignal);
    const called = await deps.callModel({
      modelId: deps.modelId,
      video: bytes,
      durationSeconds: video.durationSeconds,
      system: SYSTEM_PROMPT,
      prompt: promptText(context),
      abortSignal,
    });
    usage = called.usage;
    const { output } = called;
    read =
      !output.isRecipe || (output.ingredients.length === 0 && output.steps.length === 0)
        ? { status: "nothingFound", title: output.title?.trim() || null }
        : { status: "found", recipe: toVideoRecipe(output) };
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
      "[video-read]",
      `model=${deps.modelId}`,
      `seconds=${video.durationSeconds != null ? Math.round(video.durationSeconds) : "unknown"}`,
      `bytes=${video.bytes ?? "unknown"}`,
      `ms=${deps.now() - started}`,
      `result=${read.status}`,
      ...(read.status === "failed" ? [`error=${read.error}`] : []),
      `inputTokens=${usage.inputTokens ?? "unknown"}`,
      `outputTokens=${usage.outputTokens ?? "unknown"}`,
    ].join(" "),
  );

  return read;
}

/** What the caption already gave, as context for the video read. */
export function knownRecipeText(content: Pick<RecipeContent, "title" | "ingredients" | "steps">): string {
  return [
    content.title ? `Title: ${content.title}` : null,
    content.ingredients.length > 0
      ? `Ingredients:\n${content.ingredients.map((item) => `- ${item.original}`).join("\n")}`
      : null,
    content.steps.length > 0 ? `Steps:\n${content.steps.map((step) => step.text).join("\n")}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}

const STATED_FIELDS = [
  "description",
  "servings",
  "yieldText",
  "prepTimeMinutes",
  "cookTimeMinutes",
  "totalTimeMinutes",
  "difficulty",
  "creatorName",
] as const satisfies readonly (keyof RecipeContent)[];

function isEmptyValue(value: unknown): boolean {
  return value == null || value === "" || (Array.isArray(value) && value.length === 0);
}

/**
 * Merge rule: keep what the caption extraction gave; fill only what is
 * missing. Ingredients and steps only when the caption had none; the title
 * only when it is a placeholder (empty, "Instagram reel", the host name);
 * other stated values and estimates only where the caption left them
 * empty. The draft is marked as read from the video, with the review note
 * first; warnings about gaps the video filled go.
 */
export function mergeVideoRead(
  base: RecipeExtraction,
  read: VideoRecipe,
  { placeholderTitles = [] }: { placeholderTitles?: string[] } = {},
): RecipeExtraction {
  const video = normalizeRecipeContent(read.content);
  const merged: RecipeContent = { ...base.content };
  const title = base.content.title.trim();
  const placeholder =
    !title || /^Instagram \w+$/.test(title) || placeholderTitles.includes(title);

  if (placeholder && video.title) {
    merged.title = video.title;
  }

  if (merged.ingredients.length === 0) {
    merged.ingredients = video.ingredients;
  }

  if (merged.steps.length === 0) {
    merged.steps = video.steps;
  }

  if (merged.tags.length === 0) {
    merged.tags = video.tags;
  }

  for (const field of STATED_FIELDS) {
    if (isEmptyValue(merged[field]) && !isEmptyValue(video[field])) {
      (merged as Record<string, unknown>)[field] = video[field];
    }
  }

  // Values the caption extraction estimated stay estimates; the video's
  // estimates fill only fields that are still empty.
  const filled = applyEstimates(merged, read.estimates);
  const superseded = new Set([
    ...recipeContentGapWarnings(base.content),
    NO_RECIPE_RECOGNIZED_WARNING,
    CAPTION_HOLDS_NO_RECIPE_WARNING,
  ]);

  return {
    ...base,
    content: filled.content,
    estimated: [...new Set([...base.estimated, ...filled.estimated])],
    method: VIDEO_READ_METHOD,
    warnings: [
      ...new Set([
        VIDEO_READ_WARNING,
        ...base.warnings.filter((warning) => !superseded.has(warning)),
        ...read.warnings,
        ...recipeContentGapWarnings(filled.content),
      ]),
    ],
  };
}
