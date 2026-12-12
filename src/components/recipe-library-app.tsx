"use client";

import { useQuery } from "@tanstack/react-query";
import { BookOpenIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  RecipeLibraryDocument,
  type RecipeLibraryView,
  StartTryQueueVisitDocument,
} from "@/graphql/generated/graphql";
import { graphqlClient } from "@/lib/graphql-client";

import { AppHeader } from "./app-header";
import { CaptureForm } from "./capture-form";
import { formatMinutes } from "./recipe-content-model";
import { RecipeImage } from "./recipe-image";

const viewCopy: Record<
  RecipeLibraryView,
  { emptyTitle: string; title: string }
> = {
  ALL: { emptyTitle: "No recipes yet", title: "All Recipes" },
  COOKED_RECENTLY: {
    emptyTitle: "No Cookings yet",
    title: "Cooked recently",
  },
  DISCARDED: {
    emptyTitle: "No Discarded Recipes",
    title: "Discarded",
  },
  FAVORITES: { emptyTitle: "No Favorites yet", title: "Favorites" },
  TRY: { emptyTitle: "No recipes to try yet", title: "Try" },
};

export function RecipeLibraryApp() {
  const [view, setView] = useState<RecipeLibraryView>("TRY");
  const [tryQueueVisitId, setTryQueueVisitId] = useState(() =>
    crypto.randomUUID(),
  );
  const { data, error, isPending } = useQuery({
    queryKey: ["recipe-library", view, tryQueueVisitId],
    queryFn: async () => {
      if (view === "TRY") {
        await graphqlClient.request({
          document: StartTryQueueVisitDocument,
          variables: { visitId: tryQueueVisitId },
        });
      }

      return graphqlClient.request({
        document: RecipeLibraryDocument,
        variables: { view, visitId: tryQueueVisitId },
      });
    },
  });

  if (isPending) {
    return (
      <main
        className="flex min-h-screen items-center justify-center"
        aria-busy="true"
      >
        <p className="text-sm text-muted-foreground">Loading Recipe library…</p>
      </main>
    );
  }

  const membership = data?.meProductAccess?.user?.membership;

  if (error || !membership?.household) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <Empty className="max-w-md border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookOpenIcon />
            </EmptyMedia>
            <EmptyTitle>Member access needed</EmptyTitle>
            <EmptyDescription>
              {error
                ? error.message
                : "Open one of the access links created by the trial provisioning operation."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </main>
    );
  }

  const memberNames = data.HouseholdMemberships?.docs
    .map(({ displayName }) => displayName)
    .join(" and ");

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader memberName={membership.displayName} />
      <span
        hidden
        data-household-id={membership.household.id}
        data-testid="active-household"
      />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-5 py-8 sm:px-8 sm:py-10">
        <CaptureForm />

        <section className="flex flex-col gap-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium text-muted-foreground">
                Recipe library
              </p>
              <h1 className="text-3xl font-semibold tracking-tight">
                {viewCopy[view].title}
              </h1>
              <p className="text-sm text-muted-foreground">
                Shared with {memberNames}.
              </p>
            </div>
            <nav aria-label="Recipe views">
              <ToggleGroup
                className="w-full flex-col items-stretch sm:w-fit sm:flex-row sm:items-center"
                variant="outline"
                value={[view]}
                onValueChange={(values) => {
                  const nextView = values[0] as RecipeLibraryView | undefined;
                  if (nextView) {
                    if (nextView === "TRY" && view !== "TRY") {
                      setTryQueueVisitId(crypto.randomUUID());
                    }
                    setView(nextView);
                  }
                }}
              >
                <ToggleGroupItem className="min-h-11" value="TRY">
                  Try
                </ToggleGroupItem>
                <ToggleGroupItem className="min-h-11" value="ALL">
                  All Recipes
                </ToggleGroupItem>
                <ToggleGroupItem className="min-h-11" value="FAVORITES">
                  Favorites
                </ToggleGroupItem>
                <ToggleGroupItem
                  className="min-h-11"
                  value="COOKED_RECENTLY"
                >
                  Cooked recently
                </ToggleGroupItem>
                <ToggleGroupItem className="min-h-11" value="DISCARDED">
                  Discarded
                </ToggleGroupItem>
              </ToggleGroup>
            </nav>
          </div>

          {data.recipeLibrary.length === 0 ? (
            <Empty className="min-h-80 border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <BookOpenIcon />
                </EmptyMedia>
                <EmptyTitle>{viewCopy[view].emptyTitle}</EmptyTitle>
                <EmptyDescription>
                  Paste a recipe link above to capture the first shared Recipe.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {data.recipeLibrary.map((recipe) => (
                <li
                  key={recipe.id}
                  data-testid="recipe-card"
                  className="h-full"
                >
                  <Card
                    size="sm"
                    className="h-full overflow-hidden py-0 transition-colors hover:bg-muted/50"
                  >
                    <Link
                      href={`/recipes/${recipe.id}`}
                      className="flex h-full gap-3 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {recipe.image?.sizes?.card?.url ?? recipe.image?.url ?? recipe.imageUrl ? (
                        <RecipeImage
                          src={
                            recipe.image?.sizes?.card?.url ??
                            recipe.image?.url ??
                            recipe.imageUrl ??
                            ""
                          }
                          alt=""
                          sizes="128px"
                          className="w-28 shrink-0 self-stretch"
                        />
                      ) : null}
                      <CardHeader className="w-full py-(--card-spacing)">
                        <div className="flex items-start justify-between gap-3">
                          <CardTitle>{recipe.title}</CardTitle>
                          {view === "TRY" && recipe.unseen ? (
                            <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                              New
                            </span>
                          ) : null}
                        </div>
                        <CardDescription>
                          {[
                            recipe.publisher ??
                              (recipe.source
                                ? new URL(recipe.source.normalizedUrl).hostname
                                : null),
                            formatMinutes(recipe.totalTimeMinutes),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </CardDescription>
                        {recipe.linkOnly ? (
                          <p className="text-xs text-muted-foreground">
                            Link only · open to parse
                          </p>
                        ) : null}
                      </CardHeader>
                    </Link>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
