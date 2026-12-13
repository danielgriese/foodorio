"use client";

import { XIcon } from "lucide-react";

import type { RecipeLibraryFacetsFieldsFragment } from "@/graphql/generated/graphql";
import { cn } from "@/lib/utils";

import {
  activeFilterCount,
  EMPTY_FILTERS,
  type LibraryState,
  type ListFilterKey,
  TIME_LABELS,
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
  onChange,
  className,
}: {
  state: LibraryState;
  facets: RecipeLibraryFacetsFieldsFragment | undefined;
  /** The name of the active Recipe folder, once the folders are loaded. */
  folderName?: string;
  onChange: (next: Partial<LibraryState>) => void;
  className?: string;
}) {
  if (activeFilterCount(state) === 0) {
    return null;
  }

  const labelFor = (key: ListFilterKey, value: string) => {
    const facetKey = FACET_KEYS[key];
    const options = facetKey ? (facets?.[facetKey] as { value: string; label: string }[] | undefined) : undefined;
    return options?.find((option) => option.value === value)?.label ?? value;
  };
  const ingredientLabel = (value: string) =>
    facets?.ingredients.find((option) => option.value === value)?.label ?? value;
  const chips: Chip[] = [];

  if (state.folder) {
    chips.push({
      key: "folder",
      label: `Folder: ${folderName ?? "…"}`,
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
    chips.push({ key: "time", label: TIME_LABELS[state.totalTime], remove: { totalTime: null } });
  }
  if (state.hasImage) {
    chips.push({ key: "img", label: "With photo", remove: { hasImage: false } });
  }

  return (
    <div
      className={cn("scrollbar-none flex items-center gap-2 overflow-x-auto py-1", className)}
      aria-label="Active filters"
    >
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={() => onChange(chip.remove)}
          aria-label={`Remove filter ${chip.label}`}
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
      ))}
      <button
        type="button"
        onClick={() => onChange(EMPTY_FILTERS)}
        className="h-9 shrink-0 rounded-full px-3 text-sm font-medium text-primary hover:underline"
      >
        Clear all
      </button>
    </div>
  );
}
