import { createInstance, type i18n } from "i18next";

import { resources } from "./resources";
import {
  DEFAULT_NAMESPACE,
  FALLBACK_LANGUAGE,
  NAMESPACES,
  UI_LANGUAGES,
  type UiLanguage,
} from "./settings";

/**
 * A ready i18next instance for one language. With static `resources`
 * i18next initialises synchronously, so the instance is usable at once
 * (https://www.i18next.com/overview/api#createinstance).
 */
export function createI18n(language: UiLanguage): i18n {
  const instance = createInstance();

  void instance.init({
    lng: language,
    fallbackLng: FALLBACK_LANGUAGE,
    supportedLngs: [...UI_LANGUAGES],
    ns: [...NAMESPACES],
    defaultNS: DEFAULT_NAMESPACE,
    resources,
    // React escapes values itself.
    interpolation: { escapeValue: false },
    returnNull: false,
  });

  return instance;
}

const instances = new Map<UiLanguage, i18n>();

/** One shared instance per language. Its language never changes, so requests can share it. */
export function i18nFor(language: UiLanguage): i18n {
  let instance = instances.get(language);
  if (!instance) {
    instance = createI18n(language);
    instances.set(language, instance);
  }
  return instance;
}
