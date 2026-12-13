import { FALLBACK_LANGUAGE, isUiLanguage, type UiLanguage } from "./settings";

/** The first supported language of an `Accept-Language` header, by its q values. */
export function languageFromAcceptLanguage(header: string | null | undefined): UiLanguage | null {
  if (!header) {
    return null;
  }

  const ranked = header
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((param) => param.trim()).find((param) => param.startsWith("q="));
      const quality = q ? Number(q.slice(2)) : 1;
      return { code: tag.trim().toLowerCase().split("-")[0], quality, index };
    })
    .filter(({ quality }) => Number.isFinite(quality) && quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index);

  for (const { code } of ranked) {
    if (isUiLanguage(code)) {
      return code;
    }
  }
  return null;
}

/**
 * The interface language of one request:
 * 1. the Household member's language setting, when a member is signed in;
 * 2. the language cookie (the last language the interface showed here);
 * 3. the browser's `Accept-Language`;
 * 4. English.
 */
export function pickLanguage(sources: {
  member?: unknown;
  cookie?: unknown;
  acceptLanguage?: string | null;
}): UiLanguage {
  if (isUiLanguage(sources.member)) {
    return sources.member;
  }
  if (isUiLanguage(sources.cookie)) {
    return sources.cookie;
  }
  return languageFromAcceptLanguage(sources.acceptLanguage) ?? FALLBACK_LANGUAGE;
}
