"use client";

import { CalendarDaysIcon, ClockIcon, HeartIcon } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "react-i18next";

import { Skeleton } from "@/components/ui/skeleton";
import type { RecipeCardFieldsFragment } from "@/graphql/generated/graphql";
import { i18nFor } from "@/i18n/create-i18n";
import { enumLabel, useEnumLabel } from "@/i18n/enum-labels";
import { useUiLanguage } from "@/i18n/format";
import type { UiLanguage } from "@/i18n/settings";
import { cn } from "@/lib/utils";
import { sourcePlatform } from "@/recipes/source-platform";

import { useMe, useSetRecipeJudgment } from "./app-data";
import { CookSoonCardButton } from "./cook-soon";
import { plannedForLabel } from "./meal-plan";
import { formatEstimatedMinutes, isEstimated } from "./recipe-content-model";
import { RecipeImage } from "./recipe-image";

export function cardImageUrl(recipe: RecipeCardFieldsFragment): string | null {
  return (
    recipe.image?.sizes?.card?.url ?? recipe.image?.url ?? recipe.imageUrl ?? null
  );
}

/** "Cooked today", "Cooked 3 days ago", "Cooked 2 weeks ago", … */
export function cookedAgoLabel(lastCookedOn: unknown, language: UiLanguage): string | null {
  if (typeof lastCookedOn !== "string") {
    return null;
  }

  const t = i18nFor(language).getFixedT(null, "library");

  const cooked = new Date(lastCookedOn);
  const today = new Date();
  const days = Math.max(
    0,
    Math.round(
      (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
        Date.UTC(cooked.getUTCFullYear(), cooked.getUTCMonth(), cooked.getUTCDate())) /
        86_400_000,
    ),
  );

  if (days === 0) return t("card.cookedToday");
  if (days === 1) return t("card.cookedYesterday");
  if (days < 14) return t("card.cookedDaysAgo", { count: days });
  if (days < 60) return t("card.cookedWeeksAgo", { count: Math.round(days / 7) });
  return t("card.cookedMonthsAgo", { count: Math.round(days / 30) });
}

/**
 * The Source of a Recipe as one short name. "Pasted text", "Written by hand"
 * and "Photo / book" show in the interface language; a platform or website
 * name stays as it is.
 */
export function recipeSourceLabel(
  recipe: {
    publisher?: string | null;
    source?: { normalizedUrl?: string | null; kind?: string | null } | null;
  },
  language: UiLanguage,
): string {
  const platform = sourcePlatform(
    recipe.source?.normalizedUrl,
    recipe.publisher,
    recipe.source?.kind,
  );

  return enumLabel(i18nFor(language), "sourcePlatform", platform.value, platform.label);
}

function FavoriteButton({ recipe }: { recipe: RecipeCardFieldsFragment }) {
  const { t } = useTranslation("library");
  const setJudgment = useSetRecipeJudgment();
  const pending = setJudgment.isPending ? setJudgment.variables : undefined;
  const isFavorite = pending
    ? pending.judgment === "FAVORITE"
    : recipe.judgment === "favorite";

  if (recipe.judgment === "discarded") {
    return null;
  }

  return (
    <button
      type="button"
      aria-pressed={isFavorite}
      aria-label={
        isFavorite
          ? t("card.removeFavorite", { title: recipe.title })
          : t("card.addFavorite", { title: recipe.title })
      }
      className="absolute top-1 right-1 flex size-11 items-center justify-center rounded-full focus-visible:outline-none"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setJudgment.mutate({
          recipeId: recipe.id,
          judgment: isFavorite ? "NEUTRAL" : "FAVORITE",
        });
      }}
    >
      <span
        className={cn(
          "flex size-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition-colors",
          "ring-ring/60 [button:focus-visible>&]:ring-3",
          isFavorite && "bg-card text-primary",
        )}
      >
        <HeartIcon
          aria-hidden="true"
          className={cn("size-4", isFavorite && "fill-current")}
        />
      </span>
    </button>
  );
}

/**
 * The link covers the card. Favorite and Cook soon are separate tap targets.
 */
export function RecipeCard({
  recipe,
  variant = "grid",
  showNew = false,
  priority = false,
  meta = "source",
  includeUse,
  today = false,
}: {
  recipe: RecipeCardFieldsFragment;
  variant?: "grid" | "rail" | "wide";
  /** Show the "New" marker for a Recipe another member added. */
  showNew?: boolean;
  priority?: boolean;
  /** The secondary line: the Source, or when it was last cooked. */
  meta?: "source" | "cooked";
  /**
   * The include Ingredients this Recipe uses, by name, out of `total`. When
   * given, a line "2 of 3 · names" replaces the Source line.
   */
  includeUse?: { names: string[]; total: number };
  /** Planned for today: a "Today" marker on the photo replaces the plan line. */
  today?: boolean;
}) {
  const { t } = useTranslation("library");
  const label = useEnumLabel();
  const language = useUiLanguage();
  const { data: me } = useMe();
  const timeEstimated = isEstimated(recipe, "totalTimeMinutes");
  const time = formatEstimatedMinutes(recipe.totalTimeMinutes, timeEstimated, language);
  const discarded = recipe.judgment === "discarded";
  const planned =
    discarded || today ? null : plannedForLabel(recipe.plannedOn, language);
  const secondary =
    (meta === "cooked" ? cookedAgoLabel(recipe.lastCookedOn, language) : null) ??
    recipeSourceLabel(recipe, language);

  return (
    <div
      className={cn(
        "group/card @container relative flex flex-col",
        variant === "grid" && "h-full rounded-2xl bg-card text-card-foreground shadow-card",
        variant === "rail" && "w-40 shrink-0 snap-start sm:w-48 lg:w-auto",
        variant === "wide" && "w-[78vw] max-w-80 shrink-0 snap-start sm:w-72 lg:w-auto lg:max-w-none",
      )}
      data-testid="recipe-card"
    >
      <Link
        href={`/recipes/${recipe.id}`}
        className="flex flex-1 flex-col gap-2 rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <div className="relative">
          <RecipeImage
            src={cardImageUrl(recipe)}
            alt=""
            seed={recipe.id}
            title={recipe.title}
            hint={recipe.course}
            priority={priority}
            sizes={
              variant === "grid"
                ? "(min-width: 1280px) 20vw, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                : "320px"
            }
            className={cn(
              "w-full",
              variant === "grid" ? "rounded-t-2xl" : "rounded-2xl shadow-card",
              variant === "wide" ? "aspect-[4/3]" : "aspect-square",
              discarded && "opacity-60 grayscale",
            )}
          />
          {today ? (
            <span className="absolute top-2.5 left-2.5 flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground shadow-sm">
              <CalendarDaysIcon aria-hidden="true" className="size-3.5" />
              {t("card.today")}
            </span>
          ) : showNew && recipe.unseen ? (
            <span className="absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-highlight px-2 py-0.5 text-xs font-semibold text-highlight-foreground shadow-sm">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
              {t("card.new")}
            </span>
          ) : null}
          {discarded ? (
            <span className="absolute top-2.5 left-2.5 rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {label("view", "discarded")}
            </span>
          ) : null}
        </div>
        <div
          className={cn(
            "gap-1",
            variant === "grid" && "flex flex-1 flex-col px-2.5 pb-2.5",
            variant === "rail" && "flex flex-col px-0.5",
            variant === "wide" && "grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 px-0.5",
          )}
        >
          <h3
            className={cn(
              "line-clamp-2 font-semibold [overflow-wrap:anywhere]",
              variant === "wide"
                ? "col-span-full font-heading text-xl leading-6 tracking-tight"
                : "text-[15px] leading-5",
              variant === "grid" && "mb-auto line-clamp-3",
              discarded && "text-muted-foreground",
            )}
          >
            {recipe.title}
          </h3>
          <div
            className={cn(
              "text-[13px] leading-[18px]",
              variant === "grid"
                ? "flex flex-wrap items-center gap-x-1.5 gap-y-1 max-sm:text-xs max-sm:leading-[18px]"
                : "contents",
            )}
          >
            {time ? (
              <span className="flex items-center gap-1 font-medium text-primary">
                <ClockIcon aria-hidden="true" className="size-3.5" />
                <span aria-hidden={timeEstimated || undefined}>{time}</span>
                {timeEstimated ? (
                  <span className="sr-only">{t("card.estimated")}</span>
                ) : null}
              </span>
            ) : null}
            {includeUse ? (
              <p
                className="basis-full truncate text-muted-foreground"
                title={includeUse.names.join(", ")}
              >
                <span className="sr-only">
                  {t("card.includeUsedLabel", {
                    used: includeUse.names.length,
                    total: includeUse.total,
                    names: includeUse.names.join(", "),
                  })}
                </span>
                <span aria-hidden="true">
                  <span className="font-semibold text-success tabular-nums">
                    {t("card.includeUsed", {
                      used: includeUse.names.length,
                      total: includeUse.total,
                    })}
                  </span>
                  {" · "}
                  {includeUse.names.join(", ")}
                </span>
              </p>
            ) : null}
            {planned ? (
              <p className={cn("flex items-center gap-1 font-medium text-primary", variant === "grid" && time && "ml-auto")}>
                <CalendarDaysIcon aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="sr-only">{t("card.planned", { date: planned })}</span>
                <span aria-hidden="true">{planned}</span>
              </p>
            ) : includeUse ? null : (
              <p className={cn(
                "truncate text-muted-foreground",
                !time && "col-span-full",
                variant === "grid" && time && "min-w-0 flex-[1_0_3rem] text-right",
              )}>
                {recipe.linkOnly ? t("card.linkOnly", { source: secondary }) : secondary}
              </p>
            )}
          </div>
        </div>
      </Link>
      <FavoriteButton recipe={recipe} />
      {discarded ? null : (
        // Sits on the image's bottom right corner: the image is as tall as
        // 100% (square) or 75% (4:3) of the card's width.
        <CookSoonCardButton
          recipe={recipe}
          memberName={me?.meProductAccess?.user?.membership?.displayName ?? undefined}
          className={cn(
            "right-0",
            variant === "wide"
              ? "top-[calc(75cqw-2.75rem)]"
              : "top-[calc(100cqw-2.75rem)]",
          )}
        />
      )}
    </div>
  );
}

export function RecipeCardSkeleton({
  variant = "grid",
}: {
  variant?: "grid" | "rail" | "wide";
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2.5",
        variant === "rail" && "w-40 shrink-0 sm:w-48 lg:w-auto",
        variant === "wide" && "w-[78vw] max-w-80 shrink-0 sm:w-72 lg:w-auto lg:max-w-none",
      )}
      aria-hidden="true"
    >
      <Skeleton
        className={cn(
          "w-full rounded-2xl",
          variant === "wide" ? "aspect-[4/3]" : "aspect-square",
        )}
      />
      <Skeleton className="h-4 w-4/5 rounded-md" />
      <Skeleton className="h-3 w-1/2 rounded-md" />
    </div>
  );
}
