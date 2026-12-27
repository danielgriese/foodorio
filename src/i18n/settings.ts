/**
 * The interface languages and the i18next namespaces. Pure, so the server
 * and the client share it. Resources live in ./locales/<language>/<namespace>.json.
 *
 * To add a language: add its code here, copy ./locales/en to ./locales/<code>,
 * translate the values, and add the imports to ./resources.ts.
 */
export const UI_LANGUAGES = ["en", "de"] as const;

export type UiLanguage = (typeof UI_LANGUAGES)[number];

/** The language of a request that names no supported language. */
export const FALLBACK_LANGUAGE: UiLanguage = "en";

/** Holds the last language the interface showed, for signed-out pages. */
export const LANGUAGE_COOKIE = "foodorio-lang";

export const NAMESPACES = [
  "common",
  "nav",
  "enums",
  "home",
  "library",
  "recipe",
  "recipeForm",
  "capture",
  "plan",
  "picks",
  "household",
  "shortcut",
  "wine",
  "server",
] as const;

export type Namespace = (typeof NAMESPACES)[number];

export const DEFAULT_NAMESPACE: Namespace = "common";

export function isUiLanguage(value: unknown): value is UiLanguage {
  return typeof value === "string" && (UI_LANGUAGES as readonly string[]).includes(value);
}
