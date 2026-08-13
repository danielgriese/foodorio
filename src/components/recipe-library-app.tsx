"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpenIcon, HouseIcon, LinkIcon, UtensilsIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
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
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  RecipeLibraryDocument,
  type RecipeLibraryView,
  SaveSourceUrlDocument,
  StartTryQueueVisitDocument,
} from "@/graphql/generated/graphql";
import { graphqlClient } from "@/lib/graphql-client";
import { SOURCE_PROCESSING_POLL_INTERVAL_MS } from "@/sources/source-processing-status";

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
  const router = useRouter();
  const queryClient = useQueryClient();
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
    refetchInterval: ({ state }) =>
      state.data?.recipeLibrary.some(
        ({ titleLookupStatus }) => titleLookupStatus === "pending",
      )
        ? SOURCE_PROCESSING_POLL_INTERVAL_MS
        : false,
  });
  const saveRecipe = useMutation({
    mutationFn: (url: string) =>
      graphqlClient.request({
        document: SaveSourceUrlDocument,
        variables: { url },
      }),
    onSuccess: async ({ saveSourceUrl }) => {
      await queryClient.invalidateQueries({ queryKey: ["recipe-library"] });
      router.push(`/recipes/${saveSourceUrl.id}`);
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

  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const sourceUrl = String(formData.get("sourceUrl") ?? "");

    saveRecipe.mutate(sourceUrl);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2 font-semibold">
            <UtensilsIcon aria-hidden="true" />
            <span>Foodorio</span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span
              className="hidden items-center gap-1.5 text-muted-foreground sm:flex"
              data-household-id={membership.household.id}
              data-testid="active-household"
            >
              <HouseIcon aria-hidden="true" />
              Shared Household
            </span>
            <strong data-testid="active-membership">
              {membership.displayName}
            </strong>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-5 py-8 sm:px-8 sm:py-10">
        <Card>
          <CardHeader>
            <CardTitle>Add a Recipe</CardTitle>
            <CardDescription>
              Paste the original link to share it with your Household
              immediately.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleSave}>
            <CardContent>
              <FieldGroup>
                <Field data-invalid={Boolean(saveRecipe.error)}>
                  <FieldLabel htmlFor="source-url">Source URL</FieldLabel>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="source-url"
                      name="sourceUrl"
                      type="url"
                      inputMode="url"
                      autoComplete="url"
                      placeholder="https://…"
                      required
                      aria-invalid={Boolean(saveRecipe.error)}
                      className="h-11"
                    />
                    <Button
                      type="submit"
                      size="lg"
                      className="min-h-11"
                      disabled={saveRecipe.isPending}
                    >
                      {saveRecipe.isPending ? (
                        <Spinner data-icon="inline-start" />
                      ) : (
                        <LinkIcon data-icon="inline-start" aria-hidden="true" />
                      )}
                      {saveRecipe.isPending ? "Saving…" : "Save Recipe"}
                    </Button>
                  </div>
                  <FieldError>{saveRecipe.error?.message}</FieldError>
                </Field>
              </FieldGroup>
            </CardContent>
          </form>
        </Card>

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
                  Paste a Source URL to add the first shared Recipe.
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
                    className="h-full py-0 transition-colors hover:bg-muted/50"
                  >
                    <Link
                      href={`/recipes/${recipe.id}`}
                      className="flex h-full focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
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
                          {recipe.source
                            ? new URL(recipe.source.normalizedUrl).hostname
                            : "Source unavailable"}
                        </CardDescription>
                        {recipe.titleLookupStatus === "pending" ? (
                          <p className="text-xs text-muted-foreground">
                            Looking up title…
                          </p>
                        ) : null}
                        {recipe.titleLookupStatus === "failed" ? (
                          <p className="text-xs text-muted-foreground">
                            Link-only Recipe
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
