"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";

import { useRecipeLibrarySearch } from "../app-data";
import { FilterPanel } from "./filter-panel";
import {
  activeFilterCount,
  EMPTY_FILTERS,
  type LibraryState,
  toQueryInput,
} from "./library-state";
import { useMediaQuery } from "./use-library-state";

/**
 * The frame of a filter sheet: a bottom sheet on phones, a side sheet on
 * wide screens. `children` (a `FilterSheetBody`) mount only while it is
 * open, so each opening starts a new draft.
 */
export function FilterSheetFrame({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  const wide = useMediaQuery("(min-width: 768px)");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={wide ? "right" : "bottom"}
        showCloseButton={false}
        className={
          wide
            ? "w-full gap-0 bg-background p-0 data-[side=right]:sm:max-w-md"
            : "gap-0 rounded-t-3xl border-0 bg-background p-0 data-[side=bottom]:h-[92dvh]"
        }
      >
        {open ? children : null}
      </SheetContent>
    </Sheet>
  );
}

/** Title, "Clear all" and "Cancel", the filters, and the button that applies them. */
export function FilterSheetBody({
  description,
  canClear,
  onClear,
  onClose,
  applyLabel,
  canApply = true,
  busy = false,
  onApply,
  children,
}: {
  description: string;
  canClear: boolean;
  onClear: () => void;
  onClose: () => void;
  applyLabel: string;
  canApply?: boolean;
  busy?: boolean;
  onApply: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("library");

  return (
    <>
      <SheetHeader className="flex-row items-center justify-between gap-2 border-b px-5 py-3">
        <div className="flex flex-col">
          <SheetTitle className="text-xl font-semibold">{t("filters.title")}</SheetTitle>
          <SheetDescription className="sr-only">{description}</SheetDescription>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="touch"
            className="text-primary"
            disabled={!canClear}
            onClick={onClear}
          >
            {t("filters.clearAll")}
          </Button>
          <Button variant="ghost" size="touch" onClick={onClose}>
            {t("actions.cancel", { ns: "common" })}
          </Button>
        </div>
      </SheetHeader>
      <div className="flex-1 overflow-y-auto overscroll-contain px-5">{children}</div>
      <SheetFooter className="border-t bg-background px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button
          size="xl"
          className="w-full"
          disabled={!canApply}
          onClick={onApply}
          aria-live="polite"
        >
          {busy ? <Spinner data-icon="inline-start" /> : null}
          {applyLabel}
        </Button>
      </SheetFooter>
    </>
  );
}

/**
 * The filter sheet of the Recipe library: changes apply to a draft and
 * update the live "Show N recipes" count; the results update only when it
 * is pressed.
 */
export function FilterSheet({
  open,
  onOpenChange,
  state,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: LibraryState;
  onApply: (next: LibraryState) => void;
}) {
  return (
    <FilterSheetFrame open={open} onOpenChange={onOpenChange}>
      <RecipeFilters
        initial={state}
        onApply={(next) => {
          onApply(next);
          onOpenChange(false);
        }}
        onClose={() => onOpenChange(false)}
      />
    </FilterSheetFrame>
  );
}

function RecipeFilters({
  initial,
  onApply,
  onClose,
}: {
  initial: LibraryState;
  onApply: (next: LibraryState) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("library");
  const [draft, setDraft] = useState(initial);
  const { data, isFetching } = useRecipeLibrarySearch(toQueryInput(draft), {
    limit: 0,
  });
  const result = data?.recipeLibrarySearch;
  const count = result?.totalCount;

  return (
    <FilterSheetBody
      description={t("filters.description")}
      canClear={activeFilterCount(draft) > 0}
      onClear={() => setDraft({ ...draft, ...EMPTY_FILTERS })}
      onClose={onClose}
      applyLabel={
        count === undefined ? t("filters.showRecipes") : t("filters.showCount", { count })
      }
      canApply={count !== undefined}
      busy={isFetching}
      onApply={() => onApply(draft)}
    >
      <FilterPanel
        state={draft}
        facets={result?.facets}
        onChange={(next) => setDraft((current) => ({ ...current, ...next }))}
      />
    </FilterSheetBody>
  );
}
