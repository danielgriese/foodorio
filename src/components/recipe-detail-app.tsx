"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon, ExternalLinkIcon, UtensilsIcon } from "lucide-react";
import Link from "next/link";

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
  RecipeDetailDocument,
} from "@/graphql/generated/graphql";
import { graphqlClient } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";
import { SOURCE_PROCESSING_POLL_INTERVAL_MS } from "@/sources/source-processing-status";

export function RecipeDetailApp({ recipeId }: { recipeId: number }) {
  const queryClient = useQueryClient();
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
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["recipe-library"] }),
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
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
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
              className={cn(buttonVariants({ size: "lg" }))}
            >
              Open original
              <ExternalLinkIcon data-icon="inline-end" aria-hidden="true" />
            </a>
          </CardContent>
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
              disabled={confirmCooking.isPending}
              onClick={() => confirmCooking.mutate()}
            >
              {confirmCooking.isPending ? "Recording…" : "Confirm cooked"}
            </Button>
            {confirmCooking.isSuccess ? (
              <p className="text-sm text-muted-foreground" role="status">
                Cooking recorded for today.
              </p>
            ) : null}
            {confirmCooking.error ? (
              <p className="text-sm text-destructive" role="alert">
                {confirmCooking.error.message}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
