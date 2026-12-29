"use client";

import { CheckIcon, MinusIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, useState } from "react";
import { Trans, useTranslation } from "react-i18next";

import { formatQuantity } from "@/recipes/ingredient-parser";
import { cn } from "@/lib/utils";

import { BELOW_BAR } from "../page-layout";

type Ingredient = {
  id?: string | null;
  heading?: string | null;
  original?: string | null;
  quantity?: number | null;
  quantityMax?: number | null;
  unit?: string | null;
  name?: string | null;
  qualifiers?: string | null;
  ingredient?: { id: number; label?: string | null } | null;
};

/** Rounds a scaled amount to something a cook can measure. */
function roundForKitchen(value: number): number {
  if (value >= 100) return Math.round(value / 5) * 5;
  if (value >= 10) return Math.round(value);
  if (value >= 0.25) return Math.round(value * 4) / 4;
  return Math.round(value * 100) / 100;
}

/**
 * The parsed name and qualifiers when they read cleanly; otherwise null, and
 * the line shows its original wording (unscaled).
 */
function cleanParts(ingredient: Ingredient): { name: string; qualifiers: string | null } | null {
  const name = ingredient.name?.replace(/[\s,;:]+$/, "").trim();
  const qualifiers =
    ingredient.qualifiers?.replace(/^[\s,;:]+/, "").replace(/[\s,;:]+$/, "").trim() || null;
  const balanced = (text: string) =>
    (text.match(/\(/g)?.length ?? 0) === (text.match(/\)/g)?.length ?? 0);

  if (!name || !/^\p{L}/u.test(name) || !balanced(name) || (qualifiers && !balanced(qualifiers))) {
    return null;
  }

  return { name, qualifiers };
}

function amountText(ingredient: Ingredient, scale: number): string | null {
  if (ingredient.quantity === null || ingredient.quantity === undefined) {
    return ingredient.unit ?? null;
  }

  const quantity = formatQuantity(roundForKitchen(ingredient.quantity * scale));
  const max =
    ingredient.quantityMax !== null && ingredient.quantityMax !== undefined
      ? `–${formatQuantity(roundForKitchen(ingredient.quantityMax * scale))}`
      : "";

  return `${quantity}${max}${ingredient.unit ? ` ${ingredient.unit}` : ""}`;
}

/**
 * Ingredients with a yield stepper. Scaled quantities are estimates;
 * lines without a parsed quantity stay as written. Ticking a line is
 * local to this screen.
 */
export function IngredientList({
  ingredients,
  servings,
  yieldText,
  recipeId,
  large = false,
}: {
  ingredients: Ingredient[];
  servings: number | null | undefined;
  yieldText: string | null | undefined;
  /** Links the unmapped hint to Recipe editing. */
  recipeId: number;
  large?: boolean;
}) {
  const { t } = useTranslation("recipe");
  const [target, setTarget] = useState(servings ?? null);
  const [ticked, setTicked] = useState<Set<number>>(() => new Set());
  const scale = servings && target ? target / servings : 1;
  const isUnmapped = (ingredient: Ingredient) =>
    !ingredient.ingredient && Boolean(ingredient.original || ingredient.name);
  const unmappedCount = ingredients.filter(isUnmapped).length;

  return (
    <section className="flex flex-col gap-4" aria-labelledby="ingredients-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ingredients-title" tabIndex={-1} className={cn(BELOW_BAR, "font-heading text-2xl font-semibold tracking-tight")}>
          {t("ingredients.title")}
        </h2>
        {servings && target ? (
          <div className="flex items-center gap-1 rounded-full bg-secondary p-1">
            <button
              type="button"
              aria-label={t("ingredients.fewerServings")}
              disabled={target <= 1}
              onClick={() => setTarget((value) => Math.max(1, (value ?? 1) - 1))}
              className="flex size-10 items-center justify-center rounded-full bg-card shadow-card disabled:opacity-40"
            >
              <MinusIcon aria-hidden="true" className="size-4" />
            </button>
            <span className="min-w-24 text-center text-sm font-semibold tabular-nums" aria-live="polite">
              {t("ingredients.servings", { count: target })}
            </span>
            <button
              type="button"
              aria-label={t("ingredients.moreServings")}
              onClick={() => setTarget((value) => (value ?? 0) + 1)}
              className="flex size-10 items-center justify-center rounded-full bg-card shadow-card"
            >
              <PlusIcon aria-hidden="true" className="size-4" />
            </button>
          </div>
        ) : yieldText ? (
          <span className="text-sm text-muted-foreground">{yieldText}</span>
        ) : null}
      </div>
      {scale !== 1 && servings ? (
        <p className="-mt-2 text-xs text-muted-foreground">
          {t("ingredients.scaled", { count: servings })}
        </p>
      ) : null}
      <ul className="flex flex-col" data-testid="recipe-ingredients">
        {ingredients.map((ingredient, index) => {
          const parts = cleanParts(ingredient);
          const amount = parts ? amountText(ingredient, scale) : null;
          const done = ticked.has(index);

          return (
            <Fragment key={ingredient.id ?? index}>
              {ingredient.heading && ingredient.heading !== ingredients[index - 1]?.heading ? (
                <li className="pt-5 pb-1 text-base font-semibold text-primary">
                  {ingredient.heading}
                </li>
              ) : null}
              <li>
                <button
                  type="button"
                  aria-pressed={done}
                  onClick={() =>
                    setTicked((current) => {
                      const next = new Set(current);
                      if (next.has(index)) next.delete(index);
                      else next.add(index);
                      return next;
                    })
                  }
                  className={cn(
                    "flex w-full items-start gap-3 border-b border-border/70 py-3 text-left transition-opacity",
                    large ? "text-lg" : "text-[15px] leading-6",
                    done && "opacity-45",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground/60",
                      done && "border-success bg-success text-success-foreground",
                    )}
                  >
                    {done ? <CheckIcon className="size-3" strokeWidth={3} /> : null}
                  </span>
                  <span className={cn("min-w-0 flex-1 [overflow-wrap:anywhere]", done && "line-through")}>
                    {parts ? (
                      <>
                        <span className="font-medium">{parts.name}</span>
                        {parts.qualifiers ? (
                          <span className="text-muted-foreground">, {parts.qualifiers}</span>
                        ) : null}
                      </>
                    ) : (
                      ingredient.original
                    )}
                    {isUnmapped(ingredient) ? (
                      <span
                        role="img"
                        aria-label={t("ingredients.unmapped")}
                        title={t("ingredients.unmapped")}
                        data-testid="ingredient-unmapped-marker"
                        className="ml-2 inline-block size-2 rounded-full border border-muted-foreground/60 align-middle"
                      />
                    ) : null}
                  </span>
                  {amount ? (
                    <span className="shrink-0 text-right font-semibold tabular-nums">
                      {amount}
                    </span>
                  ) : null}
                </button>
              </li>
            </Fragment>
          );
        })}
      </ul>
      {unmappedCount > 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="ingredient-unmapped-hint">
          <Trans
            t={t}
            i18nKey="ingredients.unmappedHint"
            count={unmappedCount}
            components={{
              link: (
                <Link
                  href={`/recipes/${recipeId}/edit#ingredient-mapping`}
                  className="font-medium text-primary underline underline-offset-2"
                />
              ),
            }}
          />
        </p>
      ) : null}
    </section>
  );
}
