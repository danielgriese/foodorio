/**
 * THE one place that names the models Foodorio calls. Every model call goes
 * to Google Gemini through the AI SDK Google provider; the callers bind the
 * id with `google(modelId(kind))`.
 *
 * Interface:
 * - `modelId(kind)`: the Gemini model id for one kind of call. Each kind
 *   has its own environment variable, so one kind can move to a stronger
 *   model without touching the others.
 * - `isModelConfigured()`: whether model calls are on at all
 *   (`GOOGLE_GENERATIVE_AI_API_KEY` is set). Without it, model-assisted
 *   extraction, photo Captures, estimates, the video read, the voice
 *   filter, Recipe translation and the Ingredient model pick are off.
 * - `MODEL_MAX_RETRIES`: retries for a model call (Gemini answers 503
 *   "high demand" in short spikes).
 *
 * Pure (no provider import), so the client-side video rule can share the
 * configured check.
 *
 * Defaults (Gemini docs and pricing, 2026-12-13): `gemini-3.5-flash-lite`
 * is the stable low-cost Flash-Lite model with text, image, video and audio
 * input and structured output ($0.30 input / $2.50 output per 1M tokens).
 * In the before/after comparison against the OpenAI model (issue #60) it
 * matched on captions, web pages and estimates, at a quarter of the time.
 * On photos it misread small printed fractions ("¼" as "¾") in some runs;
 * `gemini-3.8-flash` (stronger, $0.75 / $3.75, about 60 s a photo) did not
 * fix that reliably. `gemini-4-hydrogen` ($1.50 / $7.50, about 22 s and
 * $0.03 a photo) read that fraction right in 5 of 5 runs (one old page), so
 * photos use it by default.
 */
export type ModelKind =
  /** Captions, web pages without recipe data, pasted text, link choice. */
  | "text"
  /** Photos of printed recipe pages. */
  | "vision"
  /** Classification and estimates for content read without the model. */
  | "estimates"
  /** A Stored video with its sound. */
  | "video"
  /** A spoken Recipe library filter request (audio input). */
  | "voice"
  /** Recipe translation after each save, or on request (text in, text out). */
  | "translation"
  /** Ingredient mapping: picks catalog Ingredients for unmapped lines. */
  | "ingredients"
  /** Photos of a wine label, and the lookup of the Wine they show. */
  | "wine";

type Env = Record<string, string | undefined>;

export const DEFAULT_MODEL_ID = "gemini-3.5-flash-lite";

/** Photos need the stronger model: small printed fractions. */
export const DEFAULT_VISION_MODEL_ID = "gemini-4-hydrogen";

export const MODEL_ENV_VARS: Record<ModelKind, string> = {
  text: "GEMINI_TEXT_MODEL",
  vision: "GEMINI_VISION_MODEL",
  estimates: "GEMINI_ESTIMATES_MODEL",
  video: "GEMINI_VIDEO_MODEL",
  voice: "GEMINI_VOICE_MODEL",
  translation: "GEMINI_TRANSLATION_MODEL",
  ingredients: "GEMINI_INGREDIENTS_MODEL",
  wine: "GEMINI_WINE_MODEL",
};

export const MODEL_MAX_RETRIES = 3;

export function modelId(kind: ModelKind, env: Env = process.env): string {
  return (
    env[MODEL_ENV_VARS[kind]]?.trim() ||
    (kind === "vision" ? DEFAULT_VISION_MODEL_ID : DEFAULT_MODEL_ID)
  );
}

/** Model calls are on when the Gemini key is set (server only). */
export function isModelConfigured(env: Env = process.env): boolean {
  return Boolean(env.GOOGLE_GENERATIVE_AI_API_KEY?.trim());
}
