"use client";

import { useEffect, useMemo } from "react";
import { I18nextProvider } from "react-i18next";

import { createI18n } from "./create-i18n";
import { LANGUAGE_COOKIE, type UiLanguage } from "./settings";

/**
 * Gives client components `useTranslation`. The server picks the language
 * (src/i18n/server.ts) and passes it down, so the first paint and the
 * hydration use the same texts.
 */
export function I18nProvider({
  language,
  children,
}: {
  language: UiLanguage;
  children: React.ReactNode;
}) {
  const i18n = useMemo(() => createI18n(language), [language]);

  // Signed-out pages (the access screen) read this cookie to keep the language.
  useEffect(() => {
    document.cookie = `${LANGUAGE_COOKIE}=${language}; path=/; max-age=31536000; samesite=lax`;
  }, [language]);

  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}
