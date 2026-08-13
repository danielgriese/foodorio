"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon, ExternalLinkIcon, UtensilsIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ConfirmCookingDocument,
  type RecipeJudgmentInput,
  RecipeDetailDocument,
  SetRecipeJudgmentDocument,
  UndoCookingDocument,
} from "@/graphql/generated/graphql";
import { graphqlClient } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";
import { SOURCE_PROCESSING_POLL_INTERVAL_MS } from "@/sources/source-processing-status";

export function RecipeDetailApp({ recipeId }: { recipeId: number }) {
  const queryClient = useQueryClient();
  const [showCookingJudgment, setShowCookingJudgment] = useState(false);
  const { data, error, isPending } = useQuery({
    queryKey: ["recipe", recipeId],
    queryFn: () =>
      graphqlClient.request({
        document: RecipeDetailDocument,
        variables: { id: recipeId },
      }),
    refetchInterval: ({ state }) =>
      state.data?.recipe.titleLookupStatus === "pending"
        ? SOURCE_PROCESSING_POLL_INTERVAL_MS
        : false,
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
  const sourceHost = new URL(source.normalizedUrl).hostname;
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

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2 font-semibold">
            <UtensilsIcon aria-hidden="true" />
            <span>Foodorio</span>
          </div>
          <Link
            href="/"
            className="flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeftIcon aria-hidden="true" />
            Recipe library
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-5 py-10 sm:px-8">
        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium text-muted-foreground">
            Source: {sourceHost}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {recipe.title}
          </h1>
          {recipe.titleLookupStatus === "pending" ? (
            <p className="text-sm text-muted-foreground" role="status">
              Looking up the Source title…
            </p>
          ) : null}
          {recipe.titleLookupStatus === "failed" ? (
            <p className="text-sm text-muted-foreground" role="status">
              The Source title could not be loaded.
            </p>
          ) : null}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Original Source</CardTitle>
            <CardDescription>
              This link-only Recipe keeps the original cooking instructions one
              tap away.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ size: "lg" }), "min-h-11")}
            >
              Open original
              <ExternalLinkIcon data-icon="inline-end" aria-hidden="true" />
            </a>
          </CardContent>
        </Card>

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
