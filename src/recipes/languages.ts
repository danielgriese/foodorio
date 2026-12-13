/**
 * Languages: the app language a Household member reads Recipes in, and the
 * original language of a Recipe. Pure, so the client shares the names.
 *
 * - An app language is German or English (owner decision, issue #65).
 * - A Recipe's language is any ISO 639-1 code ("de", "en", "it"), or null
 *   while Foodorio does not know it.
 */
export const APP_LANGUAGES = ["de", "en"] as const;

export type AppLanguage = (typeof APP_LANGUAGES)[number];

export const DEFAULT_APP_LANGUAGE: AppLanguage = "de";

export function isAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === "string" && (APP_LANGUAGES as readonly string[]).includes(value);
}

/** A two-letter ISO 639-1 code in lower case, or null. */
export function normalizeLanguageCode(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const code = value.trim().toLowerCase().split(/[-_]/)[0];
  return /^[a-z]{2}$/.test(code) ? code : null;
}

/** The English name of a language ("German", "Italian"); the code when unknown. */
export function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}
