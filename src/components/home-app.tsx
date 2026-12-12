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

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { RecipeLibraryView } from "@/graphql/generated/graphql";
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
          See all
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
  const today = localToday();
  const { data, isPending } = useMealPlan(addDays(today, -28), today);
  const todays = (data ?? []).filter((entry) => entry.date === today);
  const missed = (data ?? []).filter((entry) => entry.date < today && !entry.cooking);

  return (
    <section className="flex flex-col gap-3" aria-label="Today">
      <SectionHeading title="Today" />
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
              Nothing planned for today.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link
              href="/plan"
              className="flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-primary hover:underline"
            >
              <CalendarDaysIcon aria-hidden="true" className="size-4" />
              Open the Meal plan
            </Link>
            {missed.length > 0 ? (
              <Link
                href={`/plan?week=${weekStart(missed[0].date)}`}
                className="flex min-h-11 items-center rounded-lg px-1 text-sm text-muted-foreground hover:underline"
              >
                {missed.length === 1
                  ? "1 Planned Recipe was not cooked"
                  : `${missed.length} Planned Recipes were not cooked`}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function DraftsStrip() {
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
            {drafts.length === 1
              ? "1 Capture draft awaits review"
              : `${drafts.length} Capture drafts await review`}
          </span>
          <span className="truncate text-sm opacity-80">
            {processing > 0
              ? `${processing} still being read…`
              : "Review and confirm them."}
          </span>
        </span>
        <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0" />
      </Link>
    </div>
  );
}

const QUICK_LINKS = [
  { label: "Try queue", icon: ListChecksIcon, href: libraryHref({ view: "TRY" }) },
  { label: "Favorites", icon: HeartIcon, href: libraryHref({ view: "FAVORITES" }) },
  { label: "≤ 30 min", icon: ClockIcon, href: libraryHref({ totalTime: "LE30" }) },
  {
    label: "Cooked recently",
    icon: FlameIcon,
    href: libraryHref({ view: "COOKED_RECENTLY" }),
  },
];

function SearchLauncher() {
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
        <span className="sr-only">Search the Recipe library</span>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          name="q"
          type="search"
          enterKeyHint="search"
          placeholder="Search recipes, ingredients, tags…"
          className="h-12 w-full rounded-full border bg-card pr-4 pl-12 text-base shadow-card outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
        />
      </label>
    </form>
  );
}

function EmptyTryQueue() {
  const { open } = useCaptureSheet();

  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl bg-secondary p-5 sm:flex-row sm:items-center">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
        <SparklesIcon aria-hidden="true" className="size-6" />
      </span>
      <div className="flex flex-1 flex-col gap-0.5">
        <p className="font-semibold">Your Try queue is empty</p>
        <p className="text-sm text-muted-foreground">
          Capture a recipe you want to try. It waits here until you cook it.
        </p>
      </div>
      <Button size="touch" onClick={open}>
        <PlusIcon data-icon="inline-start" aria-hidden="true" />
        Capture a recipe
      </Button>
    </div>
  );
}

/** The way into Quick picks, shown with the Cook-soon list. */
function QuickPicksLink() {
  return (
    <Link
      href="/picks"
      className="flex items-center gap-3 rounded-2xl bg-primary p-3 pr-4 text-primary-foreground shadow-card transition-colors hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/15">
        <SparklesIcon aria-hidden="true" className="size-6" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">Quick picks</span>
        <span className="text-sm leading-5 text-pretty opacity-85">
          10 Recipes, one tap each. Find your Matches.
        </span>
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0" />
    </Link>
  );
}

function EmptyCookSoon() {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-secondary p-5">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
        <UtensilsIcon aria-hidden="true" className="size-6" />
      </span>
      <div className="flex flex-1 flex-col gap-0.5">
        <p className="font-semibold">Nothing on the Cook-soon list yet</p>
        <p className="text-sm text-muted-foreground">
          Tap the fork and knife on a Recipe you want to cook soon. A Recipe
          two of you want is a Match and comes first.
        </p>
      </div>
    </div>
  );
}

function Welcome() {
  return (
    <div className={PAGE_X}>
      <div className="flex flex-col gap-5 overflow-hidden rounded-3xl bg-secondary p-6 sm:p-8">
        <div className="flex flex-col gap-2">
          <h2 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
            Start your Recipe library
          </h2>
          <p className="max-w-prose text-muted-foreground">
            Paste a link to any recipe you want to try. Foodorio reads the
            ingredients and steps, and you confirm the Capture draft.
          </p>
        </div>
        <CaptureForm />
      </div>
    </div>
  );
}

export function HomeApp() {
  const { data: me } = useMe();
  const { data: all, isPending } = useRecipeLibrarySearch({ view: "ALL" }, { limit: 0 });
  const name = me?.meProductAccess?.user?.membership?.displayName;
  const libraryEmpty = !isPending && all?.recipeLibrarySearch.totalCount === 0;

  return (
    <>
      <PageHeader
        eyebrow={name ? `Hi ${name}` : undefined}
        title="What shall we cook?"
        leading={<Logo className="size-9 lg:hidden" />}
        actions={
          name ? (
            // Phones have no Household tab; the sidebar covers desktop.
            <Link
              href="/household"
              aria-label="Household"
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
          <nav aria-label="Quick views" className={cn(PAGE_X, "scrollbar-none -my-1 flex gap-2 overflow-x-auto py-1")}>
            {QUICK_LINKS.map(({ label, icon: Icon, href }) => (
              <Link
                key={label}
                href={href}
                className="flex h-10 shrink-0 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <Icon aria-hidden="true" className="size-4 text-primary" />
                {label}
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
              title="Cook soon"
              variant="wide"
              empty={<EmptyCookSoon />}
              action={<QuickPicksLink />}
            />
            <RecipeRail
              view="TRY"
              title="Try queue"
              variant="rail"
              empty={<EmptyTryQueue />}
            />
            <RecipeRail
              view="COOKED_RECENTLY"
              title="Cooked recently"
              variant="rail"
              meta="cooked"
            />
            <RecipeRail view="FAVORITES" title="Favorites" variant="rail" />
          </>
        )}
      </main>
    </>
  );
}
