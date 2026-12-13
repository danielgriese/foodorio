import { i18nFor } from "@/i18n/create-i18n";
import type { UiLanguage } from "@/i18n/settings";

/**
 * How a Recipe's Source is named and opened in the UI. A Source without a
 * URL (photographed pages, pasted text, written by hand) has no link.
 * The labels are in the interface language.
 */
type SourceLike = {
  kind?: string | null;
  page?: string | null;
  normalizedUrl?: string | null;
  creatorHandle?: string | null;
};

const KIND_KEYS = {
  photo: "source.kind.photo",
  text: "source.kind.text",
  manual: "source.kind.manual",
} as const;

const texts = (language: UiLanguage) => i18nFor(language).getFixedT(null, "recipe");

export function sourceLabel(
  source: SourceLike | null | undefined,
  language: UiLanguage,
): string | null {
  if (!source) {
    return null;
  }

  if (source.normalizedUrl) {
    return new URL(source.normalizedUrl).hostname.replace(/^www\./, "");
  }

  const key = KIND_KEYS[(source.kind ?? "") as keyof typeof KIND_KEYS];
  return key ? texts(language)(key) : null;
}

/** "p. 42" for photographed book or magazine pages. */
export function sourcePageLabel(
  source: SourceLike | null | undefined,
  language: UiLanguage,
): string | null {
  const page = source?.page?.trim();
  return page ? texts(language)("source.page", { page }) : null;
}

/** The label of the link that opens the Source, e.g. "Open in Cookidoo". */
export function openSourceLabel(source: SourceLike, language: UiLanguage): string {
  const t = texts(language);
  const host = source.normalizedUrl ? new URL(source.normalizedUrl).hostname : "";

  if (/(^|\.)cookidoo\./.test(host)) {
    return t("source.openInCookidoo");
  }

  if (/(^|\.)instagram\.com$/.test(host)) {
    return t("source.openInInstagram");
  }

  return t("source.openOriginal");
}

/** "Recipe from minimalistbaker.com": the Source of a Recipe that also has Discovery Sources. */
export function recipeFromLabel(source: SourceLike, language: UiLanguage): string | null {
  const label = sourceLabel(source, language);
  return label ? texts(language)("source.recipeFrom", { source: label }) : null;
}

/** "Seen on Instagram · @minimalistbaker": a Discovery Source. */
export function seenOnLabel(source: SourceLike, language: UiLanguage): string {
  const t = texts(language);
  const host = source.normalizedUrl ? new URL(source.normalizedUrl).hostname : "";
  const place = /(^|\.)instagram\.com$/.test(host)
    ? "Instagram"
    : /(^|\.)tiktok\.com$/.test(host)
      ? "TikTok"
      : sourceLabel(source, language);
  const handle = source.creatorHandle?.trim() || null;

  if (!place) {
    return handle ? t("source.seenOnOtherBy", { handle }) : t("source.seenOnOther");
  }

  return handle ? t("source.seenOnBy", { place, handle }) : t("source.seenOn", { place });
}
