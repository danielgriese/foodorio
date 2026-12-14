"use client";

import {
  ArrowDownUpIcon,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { RecipeLibrarySort } from "@/graphql/generated/graphql";
import { useEnumLabel } from "@/i18n/enum-labels";
import { useServerMessage } from "@/i18n/use-server-message";
import { cn } from "@/lib/utils";

import { useRecipeLibrarySearch } from "./app-data";
import { useCaptureSheet } from "./capture-sheet";
import { ActiveFilterChips } from "./library/active-filter-chips";
import { FilterSheet } from "./library/filter-sheet";
import { FolderRow } from "./library/folder-row";
import { useRecipeFolders } from "./folders/folder-data";
import { filterChipClass, QuickFilterRow } from "./library/quick-filter-row";
import {
  activeFilterCount,
  defaultSort,
  EMPTY_FILTERS,
  type LibraryState,
  ranksByIncludeIngredients,
  SORT_ORDER,
  toQueryInput,
  VIEW_ORDER,
} from "./library/library-state";
import { useLibraryState } from "./library/use-library-state";
import { VoiceFilterButton } from "./library/voice-filter-button";
import { PAGE_WIDTH, PAGE_X, PageHeader } from "./page-layout";
import { RecipeCard, RecipeCardSkeleton } from "./recipe-card";

const VIEW_FACET_VALUES = {
  TRY: "try",
  ALL: "all",
  FAVORITES: "favorites",
  COOKED_RECENTLY: "cookedRecently",
  DISCARDED: "discarded",
} as const;


function SearchField({
  value,
  onChange,
}: {
  value: string;
  onChange: (text: string) => void;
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
        className="h-11 w-full rounded-full border bg-card pr-11 pl-11 text-base shadow-card outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 [&::-webkit-search-cancel-button]:hidden"
      />
      {text ? (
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

function SortMenu({
  state,
  onChange,
}: {
  state: LibraryState;
  onChange: (sort: RecipeLibrarySort) => void;
}) {
  const { t } = useTranslation("library");
  const label = useEnumLabel();
  const sort = state.sort ?? defaultSort(state.view, state.cookSoon);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="icon-touch"
            className="bg-card shadow-card"
            aria-label={t("sort.buttonLabel", { sort: label("sort", sort) })}
          />
        }
      >
        <ArrowDownUpIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("sort.menuTitle")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={sort}
            onValueChange={(value) => onChange(value as RecipeLibrarySort)}
          >
            {SORT_ORDER.map((option) => (
              <DropdownMenuRadioItem key={option} value={option} className="min-h-11">
                {label("sort", option)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function RecipeLibraryApp({ voiceFilter = false }: { voiceFilter?: boolean }) {
  const { t } = useTranslation("library");
  const label = useEnumLabel();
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
          <div className="flex items-center gap-2">
            <SearchField
              value={state.text}
              onChange={(text) => setState({ text }, { replace: true })}
            />
            <Button
              variant="outline"
              size="icon-touch"
              className="relative bg-card shadow-card"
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
            <SortMenu state={state} onChange={(next) => setState({ sort: next })} />
            {voiceFilter ? <VoiceFilterButton state={state} onApply={(next) => setState(next)} /> : null}
          </div>
          <nav
            aria-label={t("views.label")}
            className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10"
          >
            {VIEW_ORDER.map((view) => {
              const active = state.view === view;
              const count = viewCounts.get(VIEW_FACET_VALUES[view]);

              return (
                <button
                  key={view}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setState({ view, sort: null })}
                  className={cn(
                    "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    active
                      ? "bg-foreground text-background"
                      : "bg-secondary text-secondary-foreground hover:bg-accent",
                  )}
                >
                  {label("view", view)}
                  {count !== undefined ? (
                    <span className={cn("text-xs tabular-nums", active ? "opacity-70" : "text-muted-foreground")}>
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
          <FolderRow
            folders={folders}
            activeFolder={state.folder}
            onChange={(folder) => setState({ folder })}
          />
          <QuickFilterRow
            state={state}
            facets={result?.facets}
            totalCount={result?.totalCount ?? 0}
            onChange={(next) => setState(next)}
            leading={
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
            }
          />
          <ActiveFilterChips
            state={state}
            facets={result?.facets}
            folderName={activeFolder?.name}
            folderGone={folderGone}
            onChange={(next) => setState(next)}
          />
        </div>
      </PageHeader>

      <main className={cn(PAGE_WIDTH, PAGE_X, "flex flex-1 flex-col gap-4 pt-3 pb-10")}>
        <div className="flex min-h-6 items-center justify-between gap-3 text-sm text-muted-foreground">
          <p aria-live="polite" className="shrink-0">
            {result ? t("resultCount", { count: result.totalCount }) : " "}
          </p>
          <p className="truncate">
            {ranked
              ? t("sort.includeRanked", { sort: label("sort", sort) })
              : label("sort", sort)}
          </p>
        </div>

        {error ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm">
            <p className="font-medium text-destructive">{t("loadFailed")}</p>
            <p className="text-muted-foreground">{errorMessage(error) ?? error.message}</p>
          </div>
        ) : isPending ? (
          <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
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
                    : t(`empty.${VIEW_FACET_VALUES[state.view]}.title`)}
              </h2>
              <p className="text-sm text-muted-foreground">
                {emptyFolder
                  ? t("empty.folderBody")
                  : searching
                    ? t("empty.noMatchBody")
                    : t(`empty.${VIEW_FACET_VALUES[state.view]}.body`)}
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
              "grid grid-cols-2 gap-x-3 gap-y-6 transition-opacity sm:grid-cols-3 sm:gap-x-4 xl:grid-cols-4 2xl:grid-cols-5",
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
