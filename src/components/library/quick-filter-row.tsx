"use client";

import type { RecipeLibraryFacetsFieldsFragment } from "@/graphql/generated/graphql";
import { cn } from "@/lib/utils";

import type { LibraryState } from "./library-state";
import { buildQuickFilters } from "./quick-filters";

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
}: {
  state: LibraryState;
  facets: RecipeLibraryFacetsFieldsFragment | undefined;
  totalCount: number;
  onChange: (next: Partial<LibraryState>) => void;
}) {
  const filters = facets ? buildQuickFilters(state, facets, totalCount) : [];

  if (filters.length === 0) {
    return null;
  }

  return (
    <div
      role="group"
      aria-label="Quick filters"
      className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10"
    >
      {filters.map((filter) => (
        <button
          key={filter.key}
          type="button"
          aria-pressed={filter.active}
          aria-label={`${filter.label}, ${filter.count} ${filter.count === 1 ? "Recipe" : "Recipes"}`}
          onClick={() => onChange(filter.toggle)}
          className={cn(
            "relative flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
            filter.active
              ? "border-transparent bg-accent text-accent-foreground"
              : "border-border bg-card text-foreground hover:bg-secondary",
          )}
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
