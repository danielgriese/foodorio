"use client";

import {
  PlusIcon,
  SearchIcon,
  SearchXIcon,
  SlidersHorizontalIcon,
  UtensilsIcon,
  XIcon,
} from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { useServerMessage } from "@/i18n/use-server-message";
import { cn } from "@/lib/utils";

import { useRecipeLibrarySearch } from "./app-data";
import { useCaptureSheet } from "./capture-sheet";
import { useRecipeFolders } from "./folders/folder-data";
import { ActiveFilterChips } from "./library/active-filter-chips";
import { FilterSheet } from "./library/filter-sheet";
import {
  filterChipClass,
  FolderMenu,
  SortMenu,
  VIEW_FACET,
  ViewSwitch,
} from "./library/library-header-controls";
import {
  activeFilterCount,
  defaultSort,
  EMPTY_FILTERS,
  ranksByIncludeIngredients,
  toQueryInput,
} from "./library/library-state";
import { useLibraryState } from "./library/use-library-state";
import { VoiceFilterButton } from "./library/voice-filter-button";
import { PAGE_WIDTH, PAGE_X, PageHeader } from "./page-layout";
import { RecipeCard, RecipeCardSkeleton } from "./recipe-card";



function SearchField({
  value,
  onChange,
  trailing,
}: {
  value: string;
  onChange: (text: string) => void;
  /** An icon button inside the field, at the right (the voice filter). */
  trailing?: React.ReactNode;
}) {
  const { t } = useTranslation("library");
  const [text, setText] = useState(value);
  const lastSent = useRef(value);

  // Follow outside changes, such as Back or "Clear".
  useEffect(() => {
    if (value !== lastSent.current) {
      lastSent.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (text === lastSent.current) {
      return;
    }
    const timer = setTimeout(() => {
      lastSent.current = text;
      onChange(text);
    }, 250);
    return () => clearTimeout(timer);
  }, [onChange, text]);

  return (
    <form
      role="search"
      className="relative min-w-0 flex-1"
      onSubmit={(event) => {
        event.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <label htmlFor="library-search" className="sr-only">
        {t("search.label")}
      </label>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground"
      />
      <input
        id="library-search"
        type="search"
        enterKeyHint="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={t("search.placeholder")}
        className={cn("h-11 w-full rounded-full border bg-card pl-11", trailing ? (text ? "pr-20" : "pr-12") : "pr-11", " text-base shadow-card outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 [&::-webkit-search-cancel-button]:hidden")}
      />
      {trailing ? (
        <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
          {text ? (
            <button
              type="button"
              aria-label={t("search.clear")}
              onClick={() => setText("")}
              className="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <XIcon aria-hidden="true" className="size-4" />
            </button>
          ) : null}
          {trailing}
        </div>
      ) : text ? (
        <button
          type="button"
          aria-label={t("search.clear")}
          onClick={() => setText("")}
          className="absolute top-1/2 right-0.5 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
        >
          <XIcon aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </form>
  );
}

export function RecipeLibraryApp({ voiceFilter = false }: { voiceFilter?: boolean }) {
  const { t } = useTranslation("library");
  const { errorMessage } = useServerMessage();
  const [state, setState] = useLibraryState();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { open: openCapture } = useCaptureSheet();
  const { data, error, isPending, isPlaceholderData } = useRecipeLibrarySearch(
    toQueryInput(state),
  );
  const result = data?.recipeLibrarySearch;
  const { data: folders } = useRecipeFolders();
  const activeFolder = folders?.find(({ id }) => id === state.folder);
  // A folder in the URL that is gone (deleted by a member) filters nothing.
  const folderGone = Boolean(state.folder && folders && !activeFolder);
  const emptyFolder =
    activeFolder?.recipeCount === 0 &&
    activeFilterCount(state) === 1 &&
    !state.text.trim() &&
    !state.cookSoon &&
    state.view === "ALL";
  const filterCount = activeFilterCount(state);
  const viewCounts = new Map(result?.facets.views.map((option) => [option.value, option.count]));
  const searching = Boolean(state.text.trim()) || filterCount > 0 || state.cookSoon;
  const sort = state.sort ?? defaultSort(state.view, state.cookSoon);
  const ranked = ranksByIncludeIngredients(state);
  const includeTotal = state.includeIngredients.length;
  const ingredientName = (term: string) =>
    result?.facets.ingredients.find((option) => option.value === term)?.label ?? term;
  const usesAll = (recipe: { includeTermsUsed?: string[] | null }) =>
    (recipe.includeTermsUsed?.length ?? 0) >= includeTotal;
  const someStart = ranked
    ? (result?.recipes.findIndex((recipe) => !usesAll(recipe)) ?? -1)
    : -1;
  const groupHeading = (text: string) => (
    <li className="col-span-full -mb-3 text-sm font-semibold text-foreground/80">
      <h2>{text}</h2>
    </li>
  );

  return (
    <>
      <PageHeader title={t("title")} className="border-b-border/60">
        <div className={cn(PAGE_WIDTH, PAGE_X, "flex flex-col gap-2 pb-2")}>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-3">
            <div className="flex items-center gap-2 lg:w-[28rem] lg:shrink-0">
              <SearchField
                value={state.text}
                onChange={(text) => setState({ text }, { replace: true })}
                trailing={
                  voiceFilter ? (
                    <VoiceFilterButton state={state} onApply={(next) => setState(next)} />
                  ) : undefined
                }
              />
              <Button
                variant="outline"
                size="icon-touch"
                className="relative shrink-0 bg-card shadow-card"
                aria-label={
                  filterCount
                    ? t("filters.buttonActive", { count: filterCount })
                    : t("filters.button")
                }
                onClick={() => setFiltersOpen(true)}
              >
                <SlidersHorizontalIcon aria-hidden="true" />
                {filterCount ? (
                  <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                    {filterCount}
                  </span>
                ) : null}
              </Button>
            </div>
            <div className="scrollbar-none -mx-4 flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
              <ViewSwitch
                view={state.view}
                counts={viewCounts}
                onChange={(view) => setState({ view, sort: null })}
              />
              <span
                aria-hidden="true"
                className="mx-0.5 hidden h-5 w-px shrink-0 self-center bg-border sm:block"
              />
              <FolderMenu
                folders={folders}
                activeFolder={state.folder}
                onChange={(folder) => setState({ folder })}
              />
            </div>
          </div>
          <ActiveFilterChips
            // The folder chip shows the active folder; only a deleted one shows here.
            state={folderGone ? state : { ...state, folder: null }}
            facets={result?.facets}
            folderName={activeFolder?.name}
            folderGone={folderGone}
            onChange={(next) => setState(next)}
          />
        </div>
      </PageHeader>

      <main className={cn(PAGE_WIDTH, PAGE_X, "flex flex-1 flex-col gap-4 pt-3 pb-10")}>
        <div className="flex min-h-9 items-center justify-between gap-3 text-sm text-muted-foreground">
          {/* The view switch shows the count; screen readers hear it here. */}
          <p aria-live="polite" className="sr-only">
            {result ? t("resultCount", { count: result.totalCount }) : null}
          </p>
          <button
            type="button"
            aria-pressed={state.cookSoon}
            aria-label={
              result
                ? t("cookSoon.chipLabel", { count: result.facets.cookSoon })
                : t("cookSoon.label")
            }
            onClick={() => setState({ cookSoon: !state.cookSoon, sort: null })}
            className={filterChipClass(state.cookSoon)}
          >
            <UtensilsIcon aria-hidden="true" className="size-4 text-primary" />
            {t("cookSoon.label")}
            {result ? (
              <span aria-hidden="true" className="text-xs tabular-nums text-muted-foreground">
                {result.facets.cookSoon}
              </span>
            ) : null}
          </button>
          <SortMenu sort={sort} ranked={ranked} onChange={(next) => setState({ sort: next })} />
        </div>

        {error ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm">
            <p className="font-medium text-destructive">{t("loadFailed")}</p>
            <p className="text-muted-foreground">{errorMessage(error) ?? error.message}</p>
          </div>
        ) : isPending ? (
          <ul className="grid grid-cols-2 gap-3 sm:gap-y-4 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {Array.from({ length: 8 }, (_, index) => (
              <li key={index}>
                <RecipeCardSkeleton />
              </li>
            ))}
          </ul>
        ) : result && result.totalCount === 0 ? (
          <div className="flex flex-col items-center gap-4 rounded-3xl bg-secondary px-6 py-12 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
              <SearchXIcon aria-hidden="true" className="size-7" />
            </span>
            <div className="flex max-w-sm flex-col gap-1">
              <h2 className="font-heading text-xl font-semibold">
                {emptyFolder
                  ? t("empty.folderTitle", { name: activeFolder.name })
                  : searching
                    ? t("empty.noMatchTitle")
                    : t(`empty.${VIEW_FACET[state.view]}.title`)}
              </h2>
              <p className="text-sm text-muted-foreground">
                {emptyFolder
                  ? t("empty.folderBody")
                  : searching
                    ? t("empty.noMatchBody")
                    : t(`empty.${VIEW_FACET[state.view]}.body`)}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {searching ? (
                <Button
                  size="touch"
                  variant="outline"
                  onClick={() => setState({ ...EMPTY_FILTERS, text: "" })}
                >
                  {t("empty.clearFilters")}
                </Button>
              ) : null}
              <Button size="touch" onClick={openCapture}>
                <PlusIcon data-icon="inline-start" aria-hidden="true" />
                {t("empty.capture")}
              </Button>
            </div>
          </div>
        ) : (
          <ul
            className={cn(
              "grid grid-cols-2 gap-3 sm:gap-y-4 transition-opacity sm:grid-cols-3 sm:gap-x-4 xl:grid-cols-4 2xl:grid-cols-5",
              isPlaceholderData && "opacity-60",
            )}
          >
            {result?.recipes.map((recipe, index) => (
              <Fragment key={recipe.id}>
                {ranked && index === 0 && usesAll(recipe)
                  ? groupHeading(t("includeGroups.all", { total: includeTotal }))
                  : null}
                {ranked && index === someStart && index > 0
                  ? groupHeading(t("includeGroups.some"))
                  : null}
                <li>
                  <RecipeCard
                    recipe={recipe}
                    showNew={state.view === "TRY"}
                    meta={sort === "RECENTLY_COOKED" ? "cooked" : "source"}
                    priority={index < 4}
                    includeUse={
                      ranked
                        ? {
                            names: (recipe.includeTermsUsed ?? []).map(ingredientName),
                            total: includeTotal,
                          }
                        : undefined
                    }
                  />
                </li>
              </Fragment>
            ))}
          </ul>
        )}
      </main>

      <FilterSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        state={state}
        onApply={(next) => setState(next)}
      />
    </>
  );
}
