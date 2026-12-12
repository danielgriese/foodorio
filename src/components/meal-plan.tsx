"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarPlusIcon,
  CheckIcon,
  ClockIcon,
  EllipsisVerticalIcon,
  SearchIcon,
  Undo2Icon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import {
  ConfirmPlannedCookingDocument,
  MealPlanDocument,
  MovePlannedRecipeDocument,
  type PlannedRecipeFieldsFragment,
  PlanRecipeDocument,
  RemovePlannedRecipeDocument,
  UndoCookingDocument,
} from "@/graphql/generated/graphql";
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";
import { addDays, planDateToStored, storedToPlanDate } from "@/recipes/plan-dates";

import { RECIPE_LIBRARY_QUERY_KEY, useRecipeLibrarySearch } from "./app-data";
import { formatMinutes } from "./recipe-content-model";
import { RecipeImage } from "./recipe-image";

export const MEAL_PLAN_QUERY_KEY = ["meal-plan"] as const;

export type PlannedEntry = Omit<PlannedRecipeFieldsFragment, "recipe"> & {
  recipe: NonNullable<PlannedRecipeFieldsFragment["recipe"]>;
  /** The calendar date, `YYYY-MM-DD`. */
  date: string;
};

/** Today's calendar date on this device. */
export function localToday(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");

  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function format(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00.000Z`),
  );
}

export const weekdayLabel = (date: string) => format(date, { weekday: "long" });
export const shortDateLabel = (date: string) =>
  format(date, { day: "numeric", month: "short" });

/** "Today", "Tomorrow", or "Tue 15 Dec". */
export function planDateLabel(date: string, today = localToday()): string {
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  if (date === addDays(today, -1)) return "Yesterday";
  return format(date, { weekday: "short", day: "numeric", month: "short" });
}

/** The label for a Recipe's next planned date; null once the date passed. */
export function plannedForLabel(plannedOn: unknown): string | null {
  if (typeof plannedOn !== "string") {
    return null;
  }

  const date = storedToPlanDate(plannedOn);
  return date < localToday() ? null : planDateLabel(date);
}

/** The Planned Recipes from `from` to `to` (calendar dates, inclusive). */
export function useMealPlan(from: string, to: string) {
  return useQuery({
    queryKey: [...MEAL_PLAN_QUERY_KEY, from, to],
    queryFn: async (): Promise<PlannedEntry[]> => {
      const data = await graphqlClient.request({
        document: MealPlanDocument,
        variables: { from: planDateToStored(from), to: planDateToStored(to) },
      });

      return (data.PlannedRecipes?.docs ?? []).flatMap((planned) =>
        planned.recipe
          ? [
              {
                ...planned,
                recipe: planned.recipe,
                date: storedToPlanDate(String(planned.plannedOn)),
              },
            ]
          : [],
      );
    },
  });
}

function useRefreshPlan() {
  const queryClient = useQueryClient();

  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: MEAL_PLAN_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: RECIPE_LIBRARY_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: ["recipe"] }),
    ]);
}

export function usePlanRecipe() {
  const refresh = useRefreshPlan();

  return useMutation({
    mutationFn: (variables: { recipeId: number; date: string }) =>
      graphqlClient.request({ document: PlanRecipeDocument, variables }),
    onSuccess: refresh,
  });
}

function usePlannedRecipeActions(planned: PlannedEntry) {
  const refresh = useRefreshPlan();
  const move = useMutation({
    mutationFn: (date: string) =>
      graphqlClient.request({
        document: MovePlannedRecipeDocument,
        variables: { plannedRecipeId: planned.id, date },
      }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: () =>
      graphqlClient.request({
        document: RemovePlannedRecipeDocument,
        variables: { plannedRecipeId: planned.id },
      }),
    onSuccess: refresh,
  });
  const undo = useMutation({
    mutationFn: (undoToken: string) =>
      graphqlClient.request({
        document: UndoCookingDocument,
        variables: { recipeId: planned.recipe.id, undoToken },
      }),
    onSuccess: async () => {
      cooked.reset();
      await refresh();
    },
  });
  const cooked = useMutation({
    mutationFn: () =>
      graphqlClient.request({
        document: ConfirmPlannedCookingDocument,
        variables: {
          plannedRecipeId: planned.id,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      }),
    onSuccess: refresh,
  });

  return { move, remove, undo, cooked };
}

function nextDays(today: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(today, index));
}

/** A bottom sheet that asks for a day: one of the next seven, or any date. */
export function PlanDaySheet({
  open,
  onOpenChange,
  title,
  description,
  selected,
  pending,
  error,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** The date to mark as the current choice. */
  selected?: string | null;
  pending?: boolean;
  error?: unknown;
  onPick: (date: string) => void;
}) {
  const today = localToday();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92dvh] w-full max-w-xl gap-0 overflow-y-auto rounded-t-3xl border-0 bg-background pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:bottom-6 sm:rounded-3xl"
      >
        <div aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-border" />
        <SheetHeader className="px-5 pt-4 pb-2">
          <SheetTitle className="text-2xl font-semibold">{title}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : null}
        </SheetHeader>
        <div className="flex flex-col gap-4 px-5 pt-2 pb-2">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Day">
            {nextDays(today).map((date) => (
              <button
                key={date}
                type="button"
                disabled={pending}
                aria-pressed={date === selected}
                onClick={() => onPick(date)}
                className={cn(
                  "flex h-14 flex-col items-start justify-center rounded-xl border bg-card px-4 text-left transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60",
                  date === selected && "border-primary bg-primary/10",
                  date === today && "col-span-2",
                )}
              >
                <span className="text-[15px] font-semibold">
                  {date === today
                    ? "Today"
                    : date === addDays(today, 1)
                      ? "Tomorrow"
                      : weekdayLabel(date)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {date === today || date === addDays(today, 1)
                    ? `${weekdayLabel(date)}, ${shortDateLabel(date)}`
                    : shortDateLabel(date)}
                </span>
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between gap-3 text-sm font-medium">
            Another date
            <input
              type="date"
              disabled={pending}
              className="h-11 rounded-xl border bg-card px-3 text-base"
              onChange={(event) => {
                if (event.target.value) onPick(event.target.value);
              }}
            />
          </label>
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {graphqlErrorMessage(error)}
            </p>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * "Plan" on the Recipe screen: shows the next planned date and opens the
 * day sheet. Moving or removing a Planned Recipe happens in the Meal plan.
 */
export function PlanRecipeButton({
  recipe,
}: {
  recipe: { id: number; title: string; plannedOn?: unknown };
}) {
  const [open, setOpen] = useState(false);
  const plan = usePlanRecipe();
  const planned = plannedForLabel(recipe.plannedOn);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          plan.reset();
          setOpen(true);
        }}
        className={cn(
          "flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border bg-card px-4 text-[15px] font-semibold whitespace-nowrap transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:flex-none",
          planned && "border-primary/40 text-primary",
        )}
      >
        <CalendarPlusIcon aria-hidden="true" className="size-4" />
        {planned ?? "Plan"}
      </button>
      <PlanDaySheet
        open={open}
        onOpenChange={setOpen}
        title="When will you cook it?"
        description={
          planned
            ? `Planned for ${planned.toLowerCase()}. Pick a day to plan it again; move or remove it in the Meal plan.`
            : recipe.title
        }
        selected={
          typeof recipe.plannedOn === "string" ? storedToPlanDate(recipe.plannedOn) : null
        }
        pending={plan.isPending}
        error={plan.error}
        onPick={(date) =>
          plan.mutate({ recipeId: recipe.id, date }, { onSuccess: () => setOpen(false) })
        }
      />
    </>
  );
}

function thumbUrl(recipe: PlannedEntry["recipe"]): string | null {
  return recipe.image?.sizes?.card?.url ?? recipe.image?.url ?? recipe.imageUrl ?? null;
}

/** One Planned Recipe: the Recipe, its state, "Cooked it", and a menu. */
export function PlannedRecipeRow({
  planned,
  today = localToday(),
  showDate = false,
}: {
  planned: PlannedEntry;
  today?: string;
  /** Show the planned date, for lists that mix days. */
  showDate?: boolean;
}) {
  const { move, remove, undo, cooked } = usePlannedRecipeActions(planned);
  const [moving, setMoving] = useState(false);
  const { recipe } = planned;
  const isCooked = Boolean(planned.cooking);
  const due = planned.date <= today;
  const missed = !isCooked && planned.date < today;
  const undoToken = cooked.data?.confirmPlannedCooking.undoToken;
  const time = formatMinutes(recipe.totalTimeMinutes);
  const error = cooked.error ?? undo.error ?? remove.error;
  const busy = cooked.isPending || undo.isPending || remove.isPending || move.isPending;

  return (
    <li className="flex flex-col gap-1" data-testid="planned-recipe">
      <div className="flex items-center gap-3">
        <Link
          href={`/recipes/${recipe.id}`}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
        >
          <RecipeImage
            src={thumbUrl(recipe)}
            alt=""
            seed={recipe.id}
            title={recipe.title}
            hint={recipe.course}
            sizes="64px"
            className={cn(
              "size-16 shrink-0 rounded-xl shadow-card ring-1 ring-black/5",
              missed && "opacity-60 grayscale",
            )}
          />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span
              className={cn(
                "line-clamp-2 text-[15px] leading-5 font-semibold",
                missed && "text-muted-foreground",
              )}
            >
              {recipe.title}
            </span>
            <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              {isCooked ? (
                <span className="flex items-center gap-1 font-medium text-success">
                  <CheckIcon aria-hidden="true" className="size-3.5" />
                  Cooked
                </span>
              ) : missed ? (
                <span>Not cooked</span>
              ) : time ? (
                <span className="flex items-center gap-1">
                  <ClockIcon aria-hidden="true" className="size-3.5" />
                  {time}
                </span>
              ) : null}
              {showDate ? <span>· {planDateLabel(planned.date, today)}</span> : null}
            </span>
          </span>
        </Link>
        {isCooked && undoToken ? (
          <Button
            variant="outline"
            size="touch"
            disabled={busy}
            onClick={() => undo.mutate(undoToken)}
          >
            {undo.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Undo2Icon data-icon="inline-start" aria-hidden="true" />
            )}
            Undo
          </Button>
        ) : !isCooked && due ? (
          <Button
            size="touch"
            variant={missed ? "outline" : "default"}
            disabled={busy}
            onClick={() => cooked.mutate()}
          >
            {cooked.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <CheckIcon data-icon="inline-start" aria-hidden="true" />
            )}
            Cooked it
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-touch"
                className="-mr-2 shrink-0 text-muted-foreground"
                aria-label={`Options for ${recipe.title}`}
              />
            }
          >
            <EllipsisVerticalIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuGroup>
              {missed ? (
                <DropdownMenuItem className="min-h-11" onClick={() => move.mutate(today)}>
                  Move to today
                </DropdownMenuItem>
              ) : null}
              {isCooked ? null : (
                <DropdownMenuItem className="min-h-11" onClick={() => setMoving(true)}>
                  Move to another day
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="min-h-11"
                variant="destructive"
                onClick={() => remove.mutate()}
              >
                Remove from the Meal plan
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {graphqlErrorMessage(error)}
        </p>
      ) : null}
      <PlanDaySheet
        open={moving}
        onOpenChange={setMoving}
        title="Move to which day?"
        description={recipe.title}
        selected={planned.date}
        pending={move.isPending}
        error={move.error}
        onPick={(date) => move.mutate(date, { onSuccess: () => setMoving(false) })}
      />
    </li>
  );
}

function AddRow({
  recipe,
  date,
  added,
}: {
  recipe: {
    id: number;
    title: string;
    course?: string | null;
    totalTimeMinutes?: number | null;
    imageUrl?: string | null;
    image?: { url?: string | null; sizes?: { card?: { url?: string | null } | null } | null } | null;
    cookSoonVoters?: string[] | null;
  };
  date: string;
  added: boolean;
}) {
  const plan = usePlanRecipe();
  const voters = recipe.cookSoonVoters ?? [];
  const meta = [
    voters.length >= 2 ? "Match" : voters.length === 1 ? `${voters[0]} wants this` : null,
    formatMinutes(recipe.totalTimeMinutes),
  ].filter(Boolean);

  return (
    <li>
      <button
        type="button"
        disabled={added || plan.isPending}
        onClick={() => plan.mutate({ recipeId: recipe.id, date })}
        className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <RecipeImage
          src={recipe.image?.sizes?.card?.url ?? recipe.image?.url ?? recipe.imageUrl ?? null}
          alt=""
          seed={recipe.id}
          title={recipe.title}
          hint={recipe.course}
          sizes="48px"
          className="size-12 shrink-0 rounded-lg"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-semibold">{recipe.title}</span>
          {meta.length > 0 ? (
            <span className="truncate text-[13px] text-muted-foreground">
              {meta.join(" · ")}
            </span>
          ) : null}
        </span>
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-full",
            added ? "bg-success text-success-foreground" : "bg-secondary text-primary",
          )}
        >
          {plan.isPending ? (
            <Spinner />
          ) : added ? (
            <CheckIcon aria-hidden="true" className="size-4" />
          ) : (
            <CalendarPlusIcon aria-hidden="true" className="size-4" />
          )}
        </span>
      </button>
    </li>
  );
}

/**
 * Adds Recipes to one day: the Cook-soon list first (Matches on top), then
 * the Try queue, or search results from the whole Recipe library.
 */
export function AddToDaySheet({
  date,
  plannedRecipeIds,
  onOpenChange,
}: {
  /** The day to add to; null keeps the sheet closed. */
  date: string | null;
  /** Recipes already planned on that day and not cooked. */
  plannedRecipeIds: number[];
  onOpenChange: (open: boolean) => void;
}) {
  const [text, setText] = useState("");
  const searching = text.trim().length > 1;
  const open = date !== null;
  const cookSoon = useRecipeLibrarySearch(
    { view: "ALL", cookSoon: true },
    { limit: 30, enabled: open && !searching },
  );
  const more = useRecipeLibrarySearch(
    searching ? { view: "ALL", text: text.trim() } : { view: "TRY", sort: "NEWEST" },
    { limit: 30, enabled: open },
  );
  const wanted = searching ? [] : (cookSoon.data?.recipeLibrarySearch.recipes ?? []);
  const wantedIds = new Set(wanted.map(({ id }) => id));
  const others = (more.data?.recipeLibrarySearch.recipes ?? []).filter(
    ({ id, judgment }) => judgment !== "discarded" && !wantedIds.has(id),
  );
  const section = (title: string, recipes: typeof others) =>
    recipes.length > 0 && date ? (
      <section className="flex flex-col gap-1" aria-label={title}>
        <h3 className="px-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {title}
        </h3>
        <ul className="flex flex-col">
          {recipes.map((recipe) => (
            <AddRow
              key={recipe.id}
              recipe={recipe}
              date={date}
              added={plannedRecipeIds.includes(recipe.id)}
            />
          ))}
        </ul>
      </section>
    ) : null;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setText("");
        onOpenChange(next);
      }}
    >
      <SheetContent
        side="bottom"
        className="mx-auto w-full data-[side=bottom]:h-[85dvh] max-w-xl gap-0 overflow-hidden rounded-t-3xl border-0 bg-background sm:bottom-6 sm:rounded-3xl"
      >
        <div aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border" />
        <SheetHeader className="px-5 pt-4 pb-2">
          <SheetTitle className="text-2xl font-semibold">
            {date ? `Add to ${planDateLabel(date)}` : "Add to the Meal plan"}
          </SheetTitle>
          <SheetDescription>
            Tap a Recipe to plan it. You can add several.
          </SheetDescription>
        </SheetHeader>
        <label className="relative mx-5 mb-2 block shrink-0">
          <span className="sr-only">Search the Recipe library</span>
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Search all Recipes…"
            className="h-11 w-full rounded-full border bg-card pr-4 pl-11 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
          />
        </label>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-3.5 pt-1 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {section("Cook soon", wanted)}
          {section(searching ? "Results" : "Try queue", others)}
          {more.isPending ? (
            <Spinner className="mx-auto mt-6 size-5 text-muted-foreground" />
          ) : wanted.length + others.length === 0 ? (
            <p className="px-1.5 pt-4 text-sm text-muted-foreground">
              {searching ? "No Recipes match." : "Your Recipe library is empty."}
            </p>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
