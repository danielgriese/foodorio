import { useTranslation } from "react-i18next";

import { i18nFor } from "./create-i18n";
import type { UiLanguage } from "./settings";

/**
 * Locale formats for dates, numbers and durations. All take the interface
 * language, never the browser's, so a German interface shows German dates.
 */
export function formatDate(
  value: Date | string | number,
  language: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
): string {
  return new Intl.DateTimeFormat(language, options).format(new Date(value));
}

export function formatNumber(
  value: number,
  language: string,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(language, options).format(value);
}

/** Minutes as "45 min", "1 h" or "1 h 30 min" ("1 Std. 30 Min." in German). */
export function formatMinutes(minutes: number, language: UiLanguage): string {
  const t = i18nFor(language).getFixedT(null, "common");
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes - hours * 60);

  if (hours === 0) {
    return t("duration.minutes", { count: rest });
  }
  return rest === 0
    ? t("duration.hours", { count: hours })
    : t("duration.hoursMinutes", { hours, minutes: rest });
}

/** The interface language in a client component. */
export function useUiLanguage(): UiLanguage {
  return useTranslation().i18n.language as UiLanguage;
}
