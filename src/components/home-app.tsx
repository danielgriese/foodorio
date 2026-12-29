"use client";

import {
  ChevronRightIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchXIcon,
  SparklesIcon,
  UtensilsIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import type {
  RecipeCardFieldsFragment,
  RecipeLibraryView,
} from "@/graphql/generated/graphql";
import { useEnumLabel } from "@/i18n/enum-labels";
import { cn } from "@/lib/utils";
import { QUICK_PICKS_DECK_SIZE } from "@/recipes/quick-picks-deck";

import { MemberAvatar } from "./app-shell";
import { useMe, useRecipeLibrarySearch } from "./app-data";
import { CaptureForm } from "./capture-form";
import { useCaptureSheet } from "./capture-sheet";
import { libraryHref, parseLibraryState } from "./library/library-state";
import { SearchField } from "./library/search-field";
import { VoiceFilterButton } from "./library/voice-filter-button";
import { Logo } from "./logo";
import { localToday } from "./meal-plan";
import { PAGE_WIDTH, PAGE_X, PageHeader } from "./page-layout";
import { RecipeCard, RecipeCardSkeleton } from "./recipe-card";
import { ModeSwitch } from "./wine/wine-mode";

const RAIL_LIMIT = 12;

function SectionHeading({
  title,
  count,
  href,
}: {
  title: string;
  count?: number;
  href?: string;
}) {
  const { t } = useTranslation("home");

  return (
    <div className={cn(PAGE_X, "flex items-center justify-between gap-3")}>
      <h2 className="font-heading text-xl leading-7 font-semibold tracking-tight lg:text-2xl">
        {title}
        {count ? (
          <span className="ml-2 align-middle font-sans text-sm font-medium text-muted-foreground tabular-nums">
            {count}
          </span>
        ) : null}
      </h2>
      {href ? (
        <Link
          href={href}
          className="-mr-2 flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg px-2 text-sm font-medium whitespace-nowrap text-primary hover:underline"
        >
          {t("seeAll")}
          <ChevronRightIcon aria-hidden="true" className="size-4" />
        </Link>
      ) : null}
    </div>
  );
}

/**
 * A row of cards. On phones and tablets it scrolls sideways, snaps, and
 * bleeds to the screen edge; from `lg` it is one grid row, and "See all"
 * leads to the rest.
 */
function Rail({
  variant,
  children,
}: {
  variant: "rail" | "wide";
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        PAGE_X,
        "scrollbar-none flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto pb-1 sm:scroll-px-6",
        "lg:grid lg:gap-4 lg:overflow-visible",
        variant === "rail"
          ? "lg:grid-cols-5 lg:[&>*:nth-child(n+6)]:hidden"
          : "lg:grid-cols-3 lg:[&>*:nth-child(n+4)]:hidden",
      )}
    >
      {children}
    </div>
  );
}

function RailSkeleton({ variant }: { variant: "rail" | "wide" }) {
  return (
    <Rail variant={variant}>
      {Array.from({ length: 6 }, (_, index) => (
        <RecipeCardSkeleton key={index} variant={variant} />
      ))}
    </Rail>
  );
}

function RecipeRail({
  view,
  cookSoon = false,
  title,
  variant,
  meta = "source",
  empty,
  action,
  today = [],
}: {
  view: RecipeLibraryView;
  /** Only the Cook-soon list, Matches first. */
  cookSoon?: boolean;
  title: string;
  variant: "rail" | "wide";
  meta?: "source" | "cooked";
  /** Shown when the list is empty; without it an empty rail hides. */
  empty?: React.ReactNode;
  /** A quiet line under the heading, for example the way into Quick picks. */
  action?: React.ReactNode;
  /** Today's Planned Recipes: they lead the rail with a "Today" marker. */
  today?: RecipeCardFieldsFragment[];
}) {
  const { t } = useTranslation("home");
  const { data, isPending, isError, refetch } = useRecipeLibrarySearch(
    cookSoon ? { view, cookSoon } : { view },
    { limit: RAIL_LIMIT },
  );
  const result = data?.recipeLibrarySearch;
  const todayIds = new Set(today.map(({ id }) => id));
  const rest = (result?.recipes ?? []).filter(({ id }) => !todayIds.has(id));
  const nothing = result?.totalCount === 0 && today.length === 0;

  if (!isPending && !isError && nothing && !empty) {
    return null;
  }

  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <SectionHeading
        title={title}
        count={result?.totalCount}
        href={result?.totalCount ? libraryHref({ view, cookSoon }) : undefined}
      />
      {action ? <div className={PAGE_X}>{action}</div> : null}
      {isError ? (
        <div className={PAGE_X}>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 py-1 pr-1 pl-4">
            <p role="alert" className="text-sm font-medium text-destructive">
              {t("loadFailed")}
            </p>
            <Button variant="ghost" size="touch" onClick={() => void refetch()}>
              <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
              {t("actions.retry", { ns: "common" })}
            </Button>
          </div>
        </div>
      ) : isPending ? (
        <RailSkeleton variant={variant} />
      ) : nothing ? (
        <div className={PAGE_X}>{empty}</div>
      ) : (
        <Rail variant={variant}>
          {[...today, ...rest].map((recipe, index) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              variant={variant}
              today={todayIds.has(recipe.id)}
              showNew={view === "TRY"}
              meta={meta}
              priority={index < 2}
            />
          ))}
        </Rail>
      )}
    </section>
  );
}

/** Home shows results from this many letters on. */
const SEARCH_MIN_LETTERS = 2;
const SEARCH_LIMIT = 24;

/**
 * The search text of Home, kept in the URL so Back from a Recipe returns to
 * the same results. It changes no server data, so the URL changes without
 * a navigation.
 */
function useHomeSearch() {
  const text = useSearchParams().get("q") ?? "";
  const setText = useCallback((next: string) => {
    window.history.replaceState(
      null,
      "",
      next.trim() ? `/?${new URLSearchParams({ q: next.trim() })}` : "/",
    );
  }, []);

  return [text, setText] as const;
}

/**
 * Search shows results on Home while the member types; Enter opens the
 * Recipe library with the text, and the microphone with the spoken filters.
 */
function HomeSearch({
  voiceFilter,
  text,
  onChange,
}: {
  voiceFilter: boolean;
  text: string;
  onChange: (text: string) => void;
}) {
  const { t } = useTranslation("home");
  const router = useRouter();

  return (
    <div className={cn(PAGE_X, "flex lg:max-w-2xl")}>
      <SearchField
        label={t("search.label")}
        placeholder={t("search.placeholder")}
        value={text}
        onChange={onChange}
        onSubmit={(submitted) => router.push(libraryHref({ text: submitted }))}
        trailing={
          voiceFilter ? (
            <VoiceFilterButton
              state={parseLibraryState(new URLSearchParams())}
              onApply={(next) => router.push(libraryHref(next))}
            />
          ) : undefined
        }
      />
    </div>
  );
}

/** The Recipes that match the search text, in place of the rails. */
function HomeSearchResults({ text }: { text: string }) {
  const { t } = useTranslation("library");
  const { data, isPending, isError, isPlaceholderData, refetch } = useRecipeLibrarySearch(
    { view: "ALL", text },
    { limit: SEARCH_LIMIT },
  );
  const result = data?.recipeLibrarySearch;

  return (
    <section className="flex flex-col gap-2" aria-label={t("search.results")}>
      <div aria-live="polite">
        {result ? (
          <SectionHeading
            title={t("resultCount", { count: result.totalCount })}
            href={result.totalCount ? libraryHref({ text }) : undefined}
          />
        ) : null}
      </div>
      <div className={PAGE_X}>
        {isError ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 py-1 pr-1 pl-4">
            <p role="alert" className="text-sm font-medium text-destructive">
              {t("loadFailed")}
            </p>
            <Button variant="ghost" size="touch" onClick={() => void refetch()}>
              <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
              {t("actions.retry", { ns: "common" })}
            </Button>
          </div>
        ) : result?.totalCount === 0 ? (
          <EmptyPanel icon={SearchXIcon} title={t("empty.noMatchTitle")} text={t("empty.noMatchBody")} />
        ) : (
          <ul
            className={cn(
              "grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3 sm:gap-4 lg:grid-cols-5",
              isPlaceholderData && "opacity-60",
            )}
          >
            {isPending
              ? Array.from({ length: 6 }, (_, index) => (
                  <li key={index}>
                    <RecipeCardSkeleton />
                  </li>
                ))
              : result?.recipes.map((recipe) => (
                  <li key={recipe.id}>
                    <RecipeCard recipe={recipe} />
                  </li>
                ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** A quiet panel for a list that is empty, with one way forward. */
function EmptyPanel({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl bg-secondary p-5 sm:flex-row sm:items-center">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-card text-primary">
        <Icon aria-hidden={true} className="size-5" />
      </span>
      <div className="flex flex-1 flex-col gap-0.5">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-pretty text-muted-foreground">{text}</p>
      </div>
      {action}
    </div>
  );
}

function EmptyTryQueue() {
  const { t } = useTranslation("home");
  const { open } = useCaptureSheet();

  return (
    <EmptyPanel
      icon={SparklesIcon}
      title={t("tryQueue.emptyTitle")}
      text={t("tryQueue.emptyText")}
      action={
        <Button size="touch" onClick={open}>
          <PlusIcon data-icon="inline-start" aria-hidden="true" />
          {t("tryQueue.capture")}
        </Button>
      }
    />
  );
}

/** The empty Cook-soon list: Quick picks is the way to fill it. */
function EmptyCookSoon() {
  const { t } = useTranslation("home");

  return (
    <EmptyPanel
      icon={UtensilsIcon}
      title={t("cookSoon.emptyTitle")}
      text={t("cookSoon.emptyText")}
      action={
        <Link
          href="/picks"
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <SparklesIcon aria-hidden="true" className="size-4 text-primary" />
          {t("quickPicks.title")}
        </Link>
      }
    />
  );
}

/** A quiet line into Quick picks, under the Cook-soon heading. */
function QuickPicksLink() {
  const { t } = useTranslation("home");

  return (
    <Link
      href="/picks"
      className="flex min-h-11 items-center gap-2 rounded-xl bg-secondary px-3 py-2 text-sm text-secondary-foreground hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <SparklesIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
      <span className="flex flex-1 flex-wrap items-baseline gap-x-2">
        <span className="font-semibold">{t("quickPicks.title")}</span>
        <span>{t("quickPicks.text", { count: QUICK_PICKS_DECK_SIZE })}</span>
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0" />
    </Link>
  );
}

function Welcome() {
  const { t } = useTranslation("home");

  return (
    <div className={PAGE_X}>
      <div className="flex flex-col gap-5 overflow-hidden rounded-3xl bg-secondary p-6 sm:p-8">
        <div className="flex flex-col gap-2">
          <h2 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
            {t("welcome.title")}
          </h2>
          <p className="max-w-prose text-muted-foreground">{t("welcome.text")}</p>
        </div>
        <CaptureForm />
      </div>
    </div>
  );
}

/**
 * Home answers "What shall we cook?" with food first: the Cook-soon list
 * when it has Recipes, else the Try queue, with today's Planned Recipes in
 * front. Capture drafts show as the badge on the Captures tab.
 */
export function HomeApp({ voiceFilter = false }: { voiceFilter?: boolean }) {
  const { t } = useTranslation("home");
  const label = useEnumLabel();
  const [searchText, setSearchText] = useHomeSearch();
  const { data: me } = useMe();
  const { data: all, isPending } = useRecipeLibrarySearch({ view: "ALL" }, { limit: 0 });
  const { data: planned } = useRecipeLibrarySearch(
    { view: "ALL", plannedOn: localToday() },
    { limit: 4 },
  );
  const name = me?.meProductAccess?.user?.membership?.displayName;
  const summary = all?.recipeLibrarySearch;
  const cookSoonFirst = (summary?.facets.cookSoon ?? 0) > 0;
  const today = planned?.recipeLibrarySearch.recipes ?? [];

  return (
    <>
      <PageHeader
        eyebrow={name ? t("greeting", { name }) : undefined}
        title={t("title")}
        roomy
        leading={<Logo className="size-9 lg:hidden" />}
        actions={
          name ? (
            // Phones have no Household tab; the sidebar covers desktop.
            <Link
              href="/household"
              aria-label={t("household")}
              className="flex size-11 items-center justify-center rounded-full lg:hidden"
            >
              <MemberAvatar name={name} />
            </Link>
          ) : null
        }
      >
        <div className={cn(PAGE_WIDTH, PAGE_X, "pb-2 lg:hidden")}>
          <ModeSwitch />
        </div>
      </PageHeader>
      <main className={cn(PAGE_WIDTH, "flex flex-1 flex-col gap-5 pt-2 pb-10 lg:gap-10")}>
        <HomeSearch voiceFilter={voiceFilter} text={searchText} onChange={setSearchText} />
        {searchText.trim().length >= SEARCH_MIN_LETTERS ? (
          <HomeSearchResults text={searchText.trim()} />
        ) : isPending ? (
          // One neutral placeholder until the library size is known, so a
          // new Household does not see rails flash before the welcome.
          <RailSkeleton variant="rail" />
        ) : summary?.totalCount === 0 ? (
          <Welcome />
        ) : (
          <>
            {cookSoonFirst ? (
              <RecipeRail
                view="ALL"
                cookSoon
                title={t("cookSoon.title")}
                variant="wide"
                action={<QuickPicksLink />}
                today={today}
              />
            ) : null}
            <RecipeRail
              view="TRY"
              title={label("view", "TRY")}
              variant="rail"
              empty={<EmptyTryQueue />}
              today={cookSoonFirst ? [] : today}
            />
            <RecipeRail view="FAVORITES" title={label("view", "FAVORITES")} variant="rail" />
            <RecipeRail
              view="COOKED_RECENTLY"
              title={label("view", "COOKED_RECENTLY")}
              variant="rail"
              meta="cooked"
            />
            {cookSoonFirst ? null : (
              <section className="flex flex-col gap-2" aria-label={t("cookSoon.title")}>
                <SectionHeading title={t("cookSoon.title")} />
                <div className={PAGE_X}>
                  <EmptyCookSoon />
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
