"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";

import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  type RecipeContentInput,
  RecipeDetailDocument,
  SuggestRecipeIngredientsDocument,
  UpdateRecipeDocument,
} from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";

import { useLinkOnlyConfirmation } from "./link-only-confirmation";
import { BackLink, PageBody } from "./page-layout";
import { RecipeContentForm } from "./recipe-content-form";

export function RecipeEditApp({
  recipeId,
  ingredientSuggestions = false,
}: {
  recipeId: number;
  /** "Suggest Ingredients" in the mapping panel (the model is configured). */
  ingredientSuggestions?: boolean;
}) {
  const { t } = useTranslation("recipeForm");
  const { errorMessage } = useServerMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery({
    queryKey: ["recipe", recipeId],
    queryFn: () =>
      graphqlClient.request({ document: RecipeDetailDocument, variables: { id: recipeId } }),
  });
  const save = useMutation({
    mutationFn: (content: RecipeContentInput) =>
      graphqlClient.request({
        document: UpdateRecipeDocument,
        variables: { recipeId, content },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["recipe", recipeId] }),
        queryClient.invalidateQueries({ queryKey: ["recipe-library"] }),
      ]);
      router.push(`/recipes/${recipeId}`);
    },
  });

  // Confident picks are saved by the server; reload the Recipe to show them.
  const suggest = useMutation({
    mutationFn: () =>
      graphqlClient.request({
        document: SuggestRecipeIngredientsDocument,
        variables: { recipeId },
      }),
    onSuccess: async ({ suggestRecipeIngredients }) => {
      if (suggestRecipeIngredients.mapped > 0) {
        await queryClient.invalidateQueries({ queryKey: ["recipe", recipeId] });
      }
    },
  });

  const linkOnly = useLinkOnlyConfirmation({
    hasSourceLink: Boolean(data?.recipe.source?.normalizedUrl),
  });

  return (
    <PageBody className="max-w-3xl gap-6 pt-[max(1rem,env(safe-area-inset-top))] pb-10 lg:mx-0 lg:pt-8">
        <div className="flex flex-col gap-1">
          <BackLink href={`/recipes/${recipeId}`}>{t("edit.back")}</BackLink>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">{t("edit.title")}</h1>
        </div>
        {isPending ? (
          <p className="text-sm text-muted-foreground">{t("edit.loading")}</p>
        ) : error || !data ? (
          <p className="text-sm text-destructive">{errorMessage(error)}</p>
        ) : (
          <RecipeContentForm
            source={data.recipe}
            showIngredientMapping
            suggestIngredients={
              ingredientSuggestions
                ? async () => (await suggest.mutateAsync()).suggestRecipeIngredients
                : undefined
            }
            recipePhoto={{
              recipeId,
              onChanged: async () => {
                await Promise.all([
                  queryClient.invalidateQueries({ queryKey: ["recipe", recipeId] }),
                  queryClient.invalidateQueries({ queryKey: ["recipe-library"] }),
                ]);
              },
            }}
            actions={(getInput) => (
              <div className="flex flex-col gap-3 rounded-3xl bg-secondary p-4 sm:p-5">
                {save.error ? (
                  <p className="text-sm text-destructive" role="alert">
                    {errorMessage(save.error)}
                  </p>
                ) : null}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    size="xl"
                    disabled={save.isPending}
                    onClick={() => {
                      const content = getInput();
                      linkOnly.confirmSave(content, () => save.mutate(content));
                    }}
                  >
                    {save.isPending ? <Spinner data-icon="inline-start" /> : null}
                    {t("actions.saveChanges")}
                  </Button>
                  <Link
                    href={`/recipes/${recipeId}`}
                    className={cn(buttonVariants({ variant: "ghost", size: "xl" }))}
                  >
                    {t("actions.cancel", { ns: "common" })}
                  </Link>
                </div>
              </div>
            )}
          />
        )}
        {linkOnly.dialog}
    </PageBody>
  );
}
