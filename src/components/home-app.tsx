"use client";

import {
  CalendarDaysIcon,
  ChevronRightIcon,
  ClockIcon,
  FlameIcon,
  HeartIcon,
  ListChecksIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  UtensilsIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { RecipeLibraryView } from "@/graphql/generated/graphql";
import { useEnumLabel } from "@/i18n/enum-labels";
import { cn } from "@/lib/utils";

import { addDays, weekStart } from "@/recipes/plan-dates";

import { usePendingCaptures } from "./app-header";
import { MemberAvatar } from "./app-shell";
import { localToday, PlannedRecipeRow, useMealPlan } from "./meal-plan";
import { useMe, useRecipeLibrarySearch } from "./app-data";
import { CaptureForm } from "./capture-form";
import { useCaptureSheet } from "./capture-sheet";
import { libraryHref } from "./library/library-state";
import { Logo } from "./logo";
import { PAGE_WIDTH, PAGE_X, PageHeader } from "./page-layout";
import { RecipeCard, RecipeCardSkeleton } from "./recipe-card";
import { RecipeImage } from "./recipe-image";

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
    <div className={cn(PAGE_X, "flex items-end justify-between gap-3")}>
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

/** A horizontal, snapping row of cards that bleeds to the screen edge. */
function Rail({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={cn(
        PAGE_X,
        "scrollbar-none flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto pb-1 sm:scroll-px-6 lg:scroll-px-10 lg:gap-4",
      )}
    >
      {children}
    </div>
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
}: {
  view: RecipeLibraryView;
  /** Only the Cook-soon list, Matches first. */
  cookSoon?: boolean;
  title: string;
  variant: "rail" | "wide";
  meta?: "source" | "cooked";
  empty?: React.ReactNode;
  /** Shown under the heading, for example a link into Quick picks. */
  action?: React.ReactNode;
}) {
  const { data, isPending } = useRecipeLibrarySearch(
    cookSoon ? { view, cookSoon } : { view },
    { limit: RAIL_LIMIT },
  );
  const result = data?.recipeLibrarySearch;

  if (!isPending && result?.totalCount === 0 && !empty) {
    return null;
  }

  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <SectionHeading
        title={title}
        count={result?.totalCount}
        href={result?.totalCount ? libraryHref({ view, cookSoon }) : undefined}
      />
      {action ? <div className={PAGE_X}>{action}</div> : null}
      {isPending ? (
        <Rail>
          {Array.from({ length: 4 }, (_, index) => (
            <RecipeCardSkeleton key={index} variant={variant} />
          ))}
        </Rail>
      ) : result?.totalCount === 0 ? (
        <div className={PAGE_X}>{empty}</div>
      ) : (
        <Rail>
          {result?.recipes.map((recipe, index) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              variant={variant}
              showNew={view === "TRY"}
              meta={meta}
              priority={view === "TRY" && index < 2}
            />
          ))}
        </Rail>
      )}
    </section>
  );
}

/**
 * Today's Planned Recipes with "Cooked it", and a quiet line for Planned
 * Recipes of the last four weeks that nobody cooked.
 */
function TodayBlock() {
  const { t } = useTranslation("home");
  const today = localToday();
  const { data, isPending } = useMealPlan(addDays(today, -28), today);
  const todays = (data ?? []).filter((entry) => entry.date === today);
  const missed = (data ?? []).filter((entry) => entry.date < today && !entry.cooking);

  return (
    <section className="flex flex-col gap-3" aria-label={t("today.title")}>
      <SectionHeading title={t("today.title")} />
      <div className={PAGE_X}>
        <div className="flex flex-col gap-3 rounded-2xl bg-secondary p-3">
          {isPending ? (
            <Skeleton className="h-16 w-full rounded-xl" />
          ) : todays.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {todays.map((entry) => (
                <PlannedRecipeRow key={entry.id} planned={entry} today={today} />
              ))}
            </ul>
          ) : (
            <p className="px-1 pt-1 text-[15px] text-muted-foreground">
              {t("nothingToday", { ns: "plan" })}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link
              href="/plan"
              className="flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-primary hover:underline"
            >
              <CalendarDaysIcon aria-hidden="true" className="size-4" />
              {t("openMealPlan", { ns: "plan" })}
            </Link>
            {missed.length > 0 ? (
              <Link
                href={`/plan?week=${weekStart(missed[0].date)}`}
                className="flex min-h-11 items-center rounded-lg px-1 text-sm text-muted-foreground hover:underline"
              >
                {t("today.missed", { count: missed.length })}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function DraftsStrip() {
  const { t } = useTranslation("home");
  const { data } = usePendingCaptures();
  const drafts = data?.CaptureDrafts?.docs ?? [];

  if (drafts.length === 0) {
    return null;
  }

  const processing = drafts.filter(({ status }) => status === "processing").length;

  return (
    <div className={PAGE_X}>
      <Link
        href="/captures"
        className="flex items-center gap-4 rounded-2xl bg-accent p-3 pr-4 text-accent-foreground shadow-card transition-colors hover:bg-accent/80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span className="flex -space-x-4">
          {drafts.slice(0, 3).map((draft) => (
            <RecipeImage
              key={draft.id}
              src={draft.image?.sizes?.card?.url ?? draft.image?.url ?? draft.imageUrl}
              alt=""
              seed={draft.id}
              title={draft.title}
              sizes="56px"
              className="size-12 rounded-xl ring-2 ring-accent"
            />
          ))}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">
            {t("drafts.awaiting", { count: drafts.length })}
          </span>
          <span className="truncate text-sm opacity-80">
            {processing > 0
              ? t("drafts.processing", { count: processing })
              : t("drafts.review")}
          </span>
        </span>
        <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0" />
      </Link>
    </div>
  );
}

/** Each label is a preset value: its text comes from the `enums` namespace. */
const QUICK_LINKS = [
  { group: "view", value: "TRY", icon: ListChecksIcon, href: libraryHref({ view: "TRY" }) },
  {
    group: "view",
    value: "FAVORITES",
    icon: HeartIcon,
    href: libraryHref({ view: "FAVORITES" }),
  },
  { group: "time", value: "LE30", icon: ClockIcon, href: libraryHref({ totalTime: "LE30" }) },
  {
    group: "view",
    value: "COOKED_RECENTLY",
    icon: FlameIcon,
    href: libraryHref({ view: "COOKED_RECENTLY" }),
  },
] as const;

function SearchLauncher() {
  const { t } = useTranslation("home");
  const router = useRouter();

  return (
    <form
      role="search"
      className={PAGE_X}
      onSubmit={(event) => {
        event.preventDefault();
        const text = String(new FormData(event.currentTarget).get("q") ?? "");
        router.push(libraryHref({ text }));
      }}
    >
      <label className="relative block">
        <span className="sr-only">{t("search.label")}</span>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          name="q"
          type="search"
          enterKeyHint="search"
          placeholder={t("search.placeholder")}
          className="h-12 w-full rounded-full border bg-card pr-4 pl-12 text-base shadow-card outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
        />
      </label>
    </form>
  );
}

function EmptyTryQueue() {
  const { t } = useTranslation("home");
  const { open } = useCaptureSheet();

  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl bg-secondary p-5 sm:flex-row sm:items-center">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
        <SparklesIcon aria-hidden="true" className="size-6" />
      </span>
      <div className="flex flex-1 flex-col gap-0.5">
        <p className="font-semibold">{t("tryQueue.emptyTitle")}</p>
        <p className="text-sm text-muted-foreground">
          {t("tryQueue.emptyText")}
        </p>
      </div>
      <Button size="touch" onClick={open}>
        <PlusIcon data-icon="inline-start" aria-hidden="true" />
        {t("tryQueue.capture")}
      </Button>
    </div>
  );
}

/** The way into Quick picks, shown with the Cook-soon list. */
function QuickPicksLink() {
  const { t } = useTranslation("home");

  return (
    <Link
      href="/picks"
      className="flex items-center gap-3 rounded-2xl bg-primary p-3 pr-4 text-primary-foreground shadow-card transition-colors hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/15">
        <SparklesIcon aria-hidden="true" className="size-6" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{t("quickPicks.title")}</span>
        <span className="text-sm leading-5 text-pretty opacity-85">
          {t("quickPicks.text")}
        </span>
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0" />
    </Link>
  );
}

function EmptyCookSoon() {
  const { t } = useTranslation("home");

  return (
    <div className="flex items-center gap-4 rounded-2xl bg-secondary p-5">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
        <UtensilsIcon aria-hidden="true" className="size-6" />
      </span>
      <div className="flex flex-1 flex-col gap-0.5">
        <p className="font-semibold">{t("cookSoon.emptyTitle")}</p>
        <p className="text-sm text-muted-foreground">
          {t("cookSoon.emptyText")}
        </p>
      </div>
    </div>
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
          <p className="max-w-prose text-muted-foreground">
            {t("welcome.text")}
          </p>
        </div>
        <CaptureForm />
      </div>
    </div>
  );
}

export function HomeApp() {
  const { t } = useTranslation("home");
  const label = useEnumLabel();
  const { data: me } = useMe();
  const { data: all, isPending } = useRecipeLibrarySearch({ view: "ALL" }, { limit: 0 });
  const name = me?.meProductAccess?.user?.membership?.displayName;
  const libraryEmpty = !isPending && all?.recipeLibrarySearch.totalCount === 0;

  return (
    <>
      <PageHeader
        eyebrow={name ? t("greeting", { name }) : undefined}
        title={t("title")}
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
      />
      <main className={cn(PAGE_WIDTH, "flex flex-1 flex-col gap-8 pt-2 pb-10 lg:gap-10")}>
        <div className="flex flex-col gap-4">
          <SearchLauncher />
          <nav aria-label={t("quickViews")} className={cn(PAGE_X, "scrollbar-none -my-1 flex gap-2 overflow-x-auto py-1")}>
            {QUICK_LINKS.map(({ group, value, icon: Icon, href }) => (
              <Link
                key={value}
                href={href}
                className="flex h-10 shrink-0 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <Icon aria-hidden="true" className="size-4 text-primary" />
                {label(group, value)}
              </Link>
            ))}
          </nav>
        </div>
        <DraftsStrip />
        {libraryEmpty ? (
          <Welcome />
        ) : (
          <>
            <TodayBlock />
            <RecipeRail
              view="ALL"
              cookSoon
              title={t("cookSoon.title")}
              variant="wide"
              empty={<EmptyCookSoon />}
              action={<QuickPicksLink />}
            />
            <RecipeRail
              view="TRY"
              title={label("view", "TRY")}
              variant="rail"
              empty={<EmptyTryQueue />}
            />
            <RecipeRail
              view="COOKED_RECENTLY"
              title={label("view", "COOKED_RECENTLY")}
              variant="rail"
              meta="cooked"
            />
            <RecipeRail view="FAVORITES" title={label("view", "FAVORITES")} variant="rail" />
          </>
        )}
      </main>
    </>
  );
}
