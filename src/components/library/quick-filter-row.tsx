"use client";

import { useTranslation } from "react-i18next";

import type { RecipeLibraryFacetsFieldsFragment } from "@/graphql/generated/graphql";
import { useEnumLabel } from "@/i18n/enum-labels";
import { useUiLanguage } from "@/i18n/format";
import { cn } from "@/lib/utils";

import type { LibraryState } from "./library-state";
import { buildQuickFilters } from "./quick-filters";

/** One style for every filter toggle: card when off, accent tint when on. */
export function filterChipClass(active: boolean): string {
  return cn(
    "relative flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
    active
      ? "border-primary/45 bg-accent text-accent-foreground"
      : "border-border bg-card text-foreground hover:bg-secondary",
  );
}

/**
 * A horizontally scrolling row of one-tap filters for the current result.
 * A tap changes the same filter state as the filter sheet, so both agree.
 * Chips never wrap, so the row keeps its height as the chips change.
 */
export function QuickFilterRow({
  state,
  facets,
  totalCount,
  onChange,
  leading,
}: {
  state: LibraryState;
  facets: RecipeLibraryFacetsFieldsFragment | undefined;
  totalCount: number;
  onChange: (next: Partial<LibraryState>) => void;
  /** A filter toggle that is always shown, before the facet filters. */
  leading?: React.ReactNode;
}) {
  const { t } = useTranslation("library");
  const label = useEnumLabel();
  const language = useUiLanguage();
  const filters = facets
    ? buildQuickFilters(state, facets, totalCount, { label, language })
    : [];

  if (filters.length === 0 && !leading) {
    return null;
  }

  return (
    <div
      role="group"
      aria-label={t("quickFilters.label")}
      className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10"
    >
      {leading}
      {filters.map((filter) => (
        <button
          key={filter.key}
          type="button"
          aria-pressed={filter.active}
          aria-label={t("quickFilters.chipLabel", { label: filter.label, count: filter.count })}
          onClick={() => onChange(filter.toggle)}
          className={filterChipClass(filter.active)}
        >
          {filter.label}
          <span
            aria-hidden="true"
            className="text-xs tabular-nums text-muted-foreground"
          >
            {filter.count}
          </span>
        </button>
      ))}
    </div>
  );
}
