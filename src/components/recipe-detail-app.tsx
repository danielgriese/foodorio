"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLinkIcon, PencilIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";

import { Badge } from "@/components/ui/badge";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CaptureRecipeSourceDocument,
  ConfirmCookingDocument,
  type RecipeJudgmentInput,
  RecipeDetailDocument,
  SetRecipeJudgmentDocument,
  UndoCookingDocument,
} from "@/graphql/generated/graphql";
import { formatQuantity } from "@/recipes/ingredient-parser";
import type { RecipeDiet, RecipeDifficulty } from "@/recipes/recipe-content";
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";

import { AppHeader, PENDING_CAPTURES_QUERY_KEY } from "./app-header";
import {
  DIET_LABELS,
  DIFFICULTY_LABELS,
  formatMinutes,
  heroImageUrl,
} from "./recipe-content-model";
import { RecipeImage } from "./recipe-image";
import { openSourceLabel, sourceLabel, sourcePageLabel } from "./source-attribution";

export function RecipeDetailApp({ recipeId }: { recipeId: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showCookingJudgment, setShowCookingJudgment] = useState(false);
  const { data, error, isPending } = useQuery({
    queryKey: ["recipe", recipeId],
    queryFn: () =>
      graphqlClient.request({
        document: RecipeDetailDocument,
        variables: { id: recipeId },
      }),
  });
  const parseSource = useMutation({
    mutationFn: () =>
      graphqlClient.request({
        document: CaptureRecipeSourceDocument,
        variables: { recipeId },
      }),
    onSuccess: async ({ captureRecipeSource }) => {
      await queryClient.invalidateQueries({ queryKey: PENDING_CAPTURES_QUERY_KEY });
      router.push(`/captures/${captureRecipeSource.draftId}`);
    },
  });
  const confirmCooking = useMutation({
    mutationFn: () =>
      graphqlClient.request({
        document: ConfirmCookingDocument,
        variables: {
          recipeId,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      }),
    onMutate: () => undoCooking.reset(),
    onSuccess: async () => {
      setShowCookingJudgment(true);
      await queryClient.invalidateQueries({ queryKey: ["recipe-library"] });
    },
  });
  const undoCooking = useMutation({
    mutationFn: (undoToken: string) =>
      graphqlClient.request({
        document: UndoCookingDocument,
        variables: { recipeId, undoToken },
      }),
    onSuccess: async () => {
      setShowCookingJudgment(false);
      confirmCooking.reset();
      await queryClient.invalidateQueries({ queryKey: ["recipe-library"] });
    },
  });
  const setJudgment = useMutation({
    mutationFn: (judgment: RecipeJudgmentInput) =>
      graphqlClient.request({
        document: SetRecipeJudgmentDocument,
        variables: { judgment, recipeId },
      }),
    onSuccess: async () => {
      setShowCookingJudgment(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["recipe", recipeId] }),
        queryClient.invalidateQueries({ queryKey: ["recipe-library"] }),
      ]);
    },
  });

  if (isPending) {
    return (
      <main
        className="flex min-h-screen items-center justify-center"
        aria-busy="true"
      >
        <p className="text-sm text-muted-foreground">Loading Recipe…</p>
      </main>
    );
  }

  const source = data?.recipe.source;

  if (error || !source) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-5 py-10 sm:px-8">
        <Link className="text-sm underline underline-offset-4" href="/">
          Recipe library
        </Link>
        <h1 className="text-2xl font-semibold">Recipe unavailable</h1>
        <p className="text-sm text-muted-foreground">
          {error?.message ?? "The Source is no longer available."}
        </p>
      </main>
    );
  }

  const { recipe } = data;
  const sourceHost = sourceLabel(source);
  const judgmentLabel = {
    discarded: "Discarded",
    favorite: "Favorite",
    neutral: "Keep",
  }[recipe.judgment];

  function judgmentButton(
    label: string,
    judgment: RecipeJudgmentInput,
    destructive = false,
  ) {
    return (
      <Button
        type="button"
        variant={destructive ? "destructive" : "outline"}
        className="min-h-11"
        disabled={setJudgment.isPending}
        onClick={() => setJudgment.mutate(judgment)}
      >
        {label}
      </Button>
    );
  }

  const image = heroImageUrl(recipe);
  const meta = [
    recipe.servings ? `${recipe.servings} servings` : recipe.yieldText,
    formatMinutes(recipe.prepTimeMinutes) && `Prep ${formatMinutes(recipe.prepTimeMinutes)}`,
    formatMinutes(recipe.cookTimeMinutes) && `Cook ${formatMinutes(recipe.cookTimeMinutes)}`,
    formatMinutes(recipe.totalTimeMinutes) && `Total ${formatMinutes(recipe.totalTimeMinutes)}`,
    recipe.difficulty ? DIFFICULTY_LABELS[recipe.difficulty as RecipeDifficulty] : null,
  ].filter(Boolean);
  const attribution = [recipe.publisher ?? sourceHost, recipe.creatorName, sourcePageLabel(source)]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-5 py-8 sm:px-8">
        {image ? (
          <RecipeImage
            src={image}
            alt={recipe.image?.alt ?? recipe.title}
            priority
            className="aspect-[4/3] w-full rounded-xl sm:aspect-video"
          />
        ) : null}

        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium text-muted-foreground">{attribution}</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {recipe.title}
          </h1>
          {meta.length > 0 ? (
            <p className="text-sm text-muted-foreground" data-testid="recipe-meta">
              {meta.join(" · ")}
            </p>
          ) : null}
          {(recipe.diets ?? []).length + (recipe.tags ?? []).length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {(recipe.diets ?? []).map((diet) => (
                <Badge key={diet}>{DIET_LABELS[diet as RecipeDiet]}</Badge>
              ))}
              {(recipe.tags ?? []).map((tag) => (
                <Badge key={tag} variant="secondary">
                  {tag}
                </Badge>
              ))}
            </div>
          ) : null}
          {recipe.description ? (
            <p className="text-muted-foreground">{recipe.description}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {source.url ? (
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className={cn(buttonVariants({ variant: "outline" }), "min-h-11")}
              >
                {openSourceLabel(source)}
                <ExternalLinkIcon data-icon="inline-end" aria-hidden="true" />
              </a>
            ) : null}
            <Link
              href={`/recipes/${recipe.id}/edit`}
              className={cn(buttonVariants({ variant: "outline" }), "min-h-11")}
            >
              <PencilIcon data-icon="inline-start" aria-hidden="true" />
              Edit
            </Link>
          </div>
        </div>

        {recipe.linkOnly ? (
          <Card>
            <CardHeader>
              <CardTitle>This Recipe is only a link</CardTitle>
              <CardDescription>
                Parse the Source to add ingredients and steps. Its Try queue
                state, Cookings, and judgment stay as they are.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-start gap-2">
              <Button
                type="button"
                size="lg"
                className="min-h-11"
                disabled={parseSource.isPending}
                onClick={() => parseSource.mutate()}
              >
                <SparklesIcon data-icon="inline-start" aria-hidden="true" />
                Parse this recipe
              </Button>
              {parseSource.error ? (
                <p className="text-sm text-destructive" role="alert">
                  {graphqlErrorMessage(parseSource.error)}
                </p>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {(recipe.ingredients ?? []).length > 0 ? (
          <section className="flex flex-col gap-3" aria-labelledby="ingredients-title">
            <h2 id="ingredients-title" className="text-xl font-semibold">
              Ingredients
            </h2>
            <ul className="flex flex-col gap-2" data-testid="recipe-ingredients">
              {(recipe.ingredients ?? []).map((ingredient, index) => (
                <Fragment key={ingredient.id ?? index}>
                  {ingredient.heading ? (
                    <li className="pt-2 text-sm font-semibold">{ingredient.heading}</li>
                  ) : null}
                  <li className="flex gap-3 border-b pb-2 last:border-b-0">
                    <span className="w-20 shrink-0 text-right font-medium tabular-nums">
                      {ingredient.quantity !== null && ingredient.quantity !== undefined
                        ? `${formatQuantity(ingredient.quantity)}${
                            ingredient.quantityMax
                              ? `–${formatQuantity(ingredient.quantityMax)}`
                              : ""
                          }${ingredient.unit ? ` ${ingredient.unit}` : ""}`
                        : ""}
                    </span>
                    <span>
                      {ingredient.name ?? ingredient.original}
                      {ingredient.name && ingredient.qualifiers ? (
                        <span className="text-muted-foreground">, {ingredient.qualifiers}</span>
                      ) : null}
                    </span>
                  </li>
                </Fragment>
              ))}
            </ul>
          </section>
        ) : null}

        {(recipe.steps ?? []).length > 0 ? (
          <section className="flex flex-col gap-3" aria-labelledby="steps-title">
            <h2 id="steps-title" className="text-xl font-semibold">
              Preparation
            </h2>
            <ol className="flex flex-col gap-4" data-testid="recipe-steps">
              {(recipe.steps ?? []).map((step, index) => (
                <Fragment key={step.id ?? index}>
                  {step.heading ? (
                    <li className="pt-2 text-sm font-semibold">{step.heading}</li>
                  ) : null}
                  <li className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium">
                      {index + 1}
                    </span>
                    <p className="whitespace-pre-line">{step.text}</p>
                  </li>
                </Fragment>
              ))}
            </ol>
          </section>
        ) : null}

        {recipe.instructionsHandoff ? (
          <p className="rounded-lg border p-4 text-sm">
            The cooking instructions stay at the Source.{" "}
            <a href={source.url ?? undefined} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              {openSourceLabel(source)} to cook
            </a>
            .
          </p>
        ) : null}

        {recipe.notes ? (
          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-semibold">Notes</h2>
            <p className="whitespace-pre-line text-muted-foreground">{recipe.notes}</p>
          </section>
        ) : null}

        <Card>
          <section aria-labelledby="recipe-judgment-title">
            <CardHeader>
              <CardTitle id="recipe-judgment-title">Recipe judgment</CardTitle>
              <CardDescription>
                <span className="font-medium text-foreground">
                  Current judgment: {judgmentLabel}
                </span>
                <span className="mt-1 block">
                  Change what your Household currently thinks without changing
                  Cooking history.
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {judgmentButton("Favorite", "FAVORITE")}
              {judgmentButton("Keep", "NEUTRAL")}
              {judgmentButton("Discard", "DISCARDED", true)}
            </CardContent>
          </section>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cooked this Recipe?</CardTitle>
            <CardDescription>
              Record one Household Cooking for today. Browsing this page or its
              Source never records anything.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-3">
            <Button
              type="button"
              size="lg"
              className="min-h-11"
              disabled={confirmCooking.isPending || undoCooking.isPending}
              onClick={() => confirmCooking.mutate()}
            >
              {confirmCooking.isPending ? "Recording…" : "Confirm cooked"}
            </Button>
            {confirmCooking.data ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm text-muted-foreground" role="status">
                  Cooking recorded for today.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-11"
                  disabled={undoCooking.isPending}
                  onClick={() =>
                    undoCooking.mutate(
                      confirmCooking.data.confirmCooking.undoToken,
                    )
                  }
                >
                  {undoCooking.isPending ? "Undoing…" : "Undo Cooking"}
                </Button>
              </div>
            ) : null}
            {undoCooking.isSuccess ? (
              <p className="text-sm text-muted-foreground" role="status">
                Cooking undone.
              </p>
            ) : null}
            {showCookingJudgment ? (
              <section
                className="flex w-full flex-col gap-3 rounded-lg border bg-muted/30 p-4"
                aria-labelledby="cooking-judgment-title"
              >
                <div>
                  <h3 id="cooking-judgment-title" className="font-medium">
                    Cooking judgment
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    What does your Household think of this Recipe now?
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {judgmentButton("Favorite", "FAVORITE")}
                  {judgmentButton("Keep", "NEUTRAL")}
                  {judgmentButton("Discard", "DISCARDED", true)}
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-11"
                    disabled={setJudgment.isPending}
                    onClick={() => setShowCookingJudgment(false)}
                  >
                    Not now
                  </Button>
                </div>
              </section>
            ) : null}
            {confirmCooking.error ? (
              <p className="text-sm text-destructive" role="alert">
                {confirmCooking.error.message}
              </p>
            ) : null}
            {setJudgment.error ? (
              <p className="text-sm text-destructive" role="alert">
                {setJudgment.error.message}
              </p>
            ) : null}
            {undoCooking.error ? (
              <p className="text-sm text-destructive" role="alert">
                {undoCooking.error.message}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
