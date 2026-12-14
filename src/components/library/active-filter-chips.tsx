"use client";

import { XIcon } from "lucide-react";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";

import type { RecipeLibraryFacetsFieldsFragment } from "@/graphql/generated/graphql";
import { useEnumLabel } from "@/i18n/enum-labels";
import { cn } from "@/lib/utils";

import { IncludeModeToggle } from "./filter-panel";
import {
  activeFilterCount,
  EMPTY_FILTERS,
  FACET_ENUM_GROUPS,
  type LibraryState,
  type ListFilterKey,
} from "./library-state";

type Chip = { key: string; label: string; remove: Partial<LibraryState>; tone?: "exclude" };

const FACET_KEYS: Partial<Record<ListFilterKey, keyof RecipeLibraryFacetsFieldsFragment>> = {
  courses: "courses",
  cuisines: "cuisines",
  occasions: "occasions",
  dishTypes: "dishTypes",
  diets: "diets",
  difficulties: "difficulties",
  sources: "sources",
  tags: "tags",
};

/** Removable chips for every active filter, with "Clear all" at the end. */
export function ActiveFilterChips({
  state,
  facets,
  folderName,
  folderGone = false,
  onChange,
  className,
}: {
  state: LibraryState;
  facets: RecipeLibraryFacetsFieldsFragment | undefined;
  /** The name of the active Recipe folder, once the folders are loaded. */
  folderName?: string;
  /** The active folder is not in the loaded folders (a member deleted it). */
  folderGone?: boolean;
  onChange: (next: Partial<LibraryState>) => void;
  className?: string;
}) {
  const { t } = useTranslation("library");
  const label = useEnumLabel();

  if (activeFilterCount(state) === 0) {
    return null;
  }

  const labelFor = (key: ListFilterKey, value: string) => {
    const facetKey = FACET_KEYS[key];
    const options = facetKey ? (facets?.[facetKey] as { value: string; label: string }[] | undefined) : undefined;
    const serverLabel = options?.find((option) => option.value === value)?.label ?? value;
    const group = FACET_ENUM_GROUPS[key];
    return group ? label(group, value, serverLabel) : serverLabel;
  };
  const ingredientLabel = (value: string) =>
    facets?.ingredients.find((option) => option.value === value)?.label ?? value;
  const chips: Chip[] = [];

  if (state.folder) {
    chips.push({
      key: "folder",
      label: folderGone
        ? t("chips.folderDeleted")
        : t("chips.folder", { name: folderName ?? "…" }),
      remove: { folder: null },
    });
  }

  for (const key of Object.keys(FACET_KEYS) as ListFilterKey[]) {
    for (const value of state[key]) {
      chips.push({
        key: `${key}:${value}`,
        label: labelFor(key, value),
        remove: { [key]: state[key].filter((item) => item !== value) },
      });
    }
  }
  // The "Must contain all" toggle goes right before the include chips.
  const toggleAt = chips.length;
  for (const value of state.includeIngredients) {
    chips.push({
      key: `inc:${value}`,
      label: `+ ${ingredientLabel(value)}`,
      remove: { includeIngredients: state.includeIngredients.filter((item) => item !== value) },
    });
  }
  for (const value of state.excludeIngredients) {
    chips.push({
      key: `exc:${value}`,
      label: `− ${ingredientLabel(value)}`,
      tone: "exclude",
      remove: { excludeIngredients: state.excludeIngredients.filter((item) => item !== value) },
    });
  }
  if (state.totalTime) {
    chips.push({ key: "time", label: label("time", state.totalTime), remove: { totalTime: null } });
  }
  if (state.hasImage) {
    chips.push({ key: "img", label: t("chips.withPhoto"), remove: { hasImage: false } });
  }

  return (
    <div
      className={cn("scrollbar-none flex items-center gap-2 overflow-x-auto py-1", className)}
      aria-label={t("chips.label")}
    >
      {chips.map((chip, index) => (
        <Fragment key={chip.key}>
          {index === toggleAt ? <IncludeModeToggle state={state} onChange={onChange} /> : null}
          <button
            type="button"
            onClick={() => onChange(chip.remove)}
            aria-label={t("chips.remove", { label: chip.label })}
            className={cn(
              "flex h-9 shrink-0 items-center gap-1 rounded-full pr-2 pl-3 text-sm font-medium transition-colors",
              chip.tone === "exclude"
                ? "bg-destructive/10 text-destructive hover:bg-destructive/15"
                : "bg-accent text-accent-foreground hover:bg-accent/70",
            )}
          >
            {chip.label}
            <XIcon aria-hidden="true" className="size-4 opacity-70" />
          </button>
        </Fragment>
      ))}
      <button
        type="button"
        onClick={() => onChange(EMPTY_FILTERS)}
        className="h-9 shrink-0 rounded-full px-3 text-sm font-medium text-primary hover:underline"
      >
        {t("filters.clearAll")}
      </button>
    </div>
  );
}
