"use client";

import type { i18n } from "i18next";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import type enEnums from "./locales/en/enums.json";

/** A group of preset values in ./locales/<language>/enums.json. */
export type EnumGroup = keyof typeof enEnums;

/** "COOKED_RECENTLY" (GraphQL) and "cookedRecently" (stored) name the same value. */
function valueKey(value: string): string {
  return /^[A-Z0-9_]+$/.test(value)
    ? value.toLowerCase().replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase())
    : value;
}

/**
 * The label of a preset value (course, cuisine, diet, view, …) in the
 * interface language. A value without a text (a free tag, an old stored
 * value) shows `fallback`, else the value itself.
 */
export function enumLabel(
  instance: i18n,
  group: EnumGroup,
  value: string,
  fallback?: string | null,
): string {
  const key = `enums:${group}.${valueKey(value)}`;

  return instance.exists(key)
    ? (instance.t as (key: string) => string)(key)
    : (fallback ?? value);
}

/** `label("course", "main")` gives "Main" or "Hauptgericht". */
export function useEnumLabel() {
  const { i18n } = useTranslation();

  return useCallback(
    (group: EnumGroup, value: string, fallback?: string | null) =>
      enumLabel(i18n, group, value, fallback),
    [i18n],
  );
}
