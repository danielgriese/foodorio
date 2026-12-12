"use client";

import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { addDays, isPlanDate, weekStart } from "@/recipes/plan-dates";

import {
  AddToDaySheet,
  localToday,
  PlannedRecipeRow,
  shortDateLabel,
  useMealPlan,
  weekdayLabel,
} from "./meal-plan";
import { PAGE_X, PageHeader } from "./page-layout";

/** The Meal plan: one week of days, each with its Planned Recipes. */
export function MealPlanApp() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const today = localToday();
  const requested = params.get("week");
  const monday = weekStart(requested && isPlanDate(requested) ? requested : today);
  const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  const { data, error, isPending } = useMealPlan(monday, days[6]);
  const [addTo, setAddTo] = useState<string | null>(null);
  const thisWeek = monday === weekStart(today);
  const goTo = (week: string) =>
    router.replace(week === weekStart(today) ? pathname : `${pathname}?week=${week}`, {
      scroll: false,
    });

  return (
    <>
      <PageHeader
        title="Meal plan"
        eyebrow={
          thisWeek
            ? "This week"
            : monday === addDays(weekStart(today), 7)
              ? "Next week"
              : monday === addDays(weekStart(today), -7)
                ? "Last week"
                : undefined
        }
        className="border-b-border/60"
        actions={
          <>
            <Button
              variant="outline"
              size="icon-touch"
              className="bg-card shadow-card"
              aria-label="Previous week"
              onClick={() => goTo(addDays(monday, -7))}
            >
              <ChevronLeftIcon aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon-touch"
              className="bg-card shadow-card"
              aria-label="Next week"
              onClick={() => goTo(addDays(monday, 7))}
            >
              <ChevronRightIcon aria-hidden="true" />
            </Button>
          </>
        }
      />
      <main className={cn(PAGE_X, "mx-auto flex w-full max-w-3xl flex-1 flex-col gap-2 pt-3 pb-10")}>
        <div className="flex min-h-9 items-center justify-between gap-3 text-sm text-muted-foreground">
          <p aria-live="polite">
            {shortDateLabel(monday)} – {shortDateLabel(days[6])}
          </p>
          {thisWeek ? null : (
            <Button variant="ghost" size="lg" className="text-primary" onClick={() => goTo(weekStart(today))}>
              Back to this week
            </Button>
          )}
        </div>
        {error ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm">
            <p className="font-medium text-destructive">The Meal plan did not load.</p>
            <p className="text-muted-foreground">{error.message}</p>
          </div>
        ) : (
          <ol className="flex flex-col">
            {days.map((date) => {
              const planned = (data ?? []).filter((entry) => entry.date === date);
              const isToday = date === today;
              const past = date < today;

              return (
                <li
                  key={date}
                  aria-current={isToday ? "date" : undefined}
                  className={cn(
                    "flex flex-col gap-3 border-b py-3 last:border-b-0",
                    isToday && "-mx-3 rounded-2xl border-b-0 bg-secondary px-3",
                  )}
                  data-testid="plan-day"
                  data-date={date}
                >
                  <div className="flex items-center gap-2">
                    <h2
                      className={cn(
                        "flex flex-1 items-baseline gap-2 font-heading text-lg font-semibold",
                        past && "text-muted-foreground",
                      )}
                    >
                      {isToday ? (
                        <span className="rounded-full bg-primary px-2.5 py-0.5 font-sans text-xs font-semibold text-primary-foreground">
                          Today
                        </span>
                      ) : null}
                      {weekdayLabel(date)}
                      <span className="font-sans text-sm font-normal text-muted-foreground">
                        {shortDateLabel(date)}
                      </span>
                    </h2>
                    <Button
                      variant="ghost"
                      size="icon-touch"
                      className="-mr-2 text-primary"
                      aria-label={`Add a Recipe to ${weekdayLabel(date)}`}
                      onClick={() => setAddTo(date)}
                    >
                      <PlusIcon aria-hidden="true" />
                    </Button>
                  </div>
                  {isPending ? (
                    <Skeleton className="h-16 w-full rounded-xl" />
                  ) : planned.length > 0 ? (
                    <ul className="flex flex-col gap-3">
                      {planned.map((entry) => (
                        <PlannedRecipeRow key={entry.id} planned={entry} today={today} />
                      ))}
                    </ul>
                  ) : isToday ? (
                    <p className="pb-1 text-sm text-muted-foreground">
                      Nothing planned for today.
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </main>
      <AddToDaySheet
        date={addTo}
        plannedRecipeIds={(data ?? [])
          .filter((entry) => entry.date === addTo && !entry.cooking)
          .map((entry) => entry.recipe.id)}
        onOpenChange={(open) => {
          if (!open) setAddTo(null);
        }}
      />
    </>
  );
}
