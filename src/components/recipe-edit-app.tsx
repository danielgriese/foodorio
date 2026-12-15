"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { type RefObject, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  type RecipeContentInput,
  RecipeDetailDocument,
  SuggestRecipeIngredientsDocument,
  UpdateRecipeDocument,
} from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";

import { useLinkOnlyConfirmation } from "./link-only-confirmation";
import { PageBody } from "./page-layout";
import { RecipeContentForm } from "./recipe-content-form";
import { leaveRecipeEdit } from "./recipe-edit-return";

/** Guard in-app links, same-document Back, and closing or reloading the tab. */
function UnsavedChanges({ leaving }: { leaving: RefObject<boolean> }) {
  const { t } = useTranslation("recipeForm");
  useEffect(() => {
    const current = window.location.href;
    const confirmDiscard = () => window.confirm(t("edit.discard"));
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function onLink(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (
        !link ||
        link.target ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      if (
        link.origin === location.origin &&
        link.pathname !== location.pathname &&
        !confirmDiscard()
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    function onBack(event: PopStateEvent) {
      if (leaving.current || location.href === current || confirmDiscard()) return;
      // Keep Next from unmounting the form while the browser restores the entry.
      event.stopImmediatePropagation();
      history.forward();
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onLink, true);
    window.addEventListener("popstate", onBack, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onLink, true);
      window.removeEventListener("popstate", onBack, true);
    };
  }, [t, leaving]);
  return null;
}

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
  // Set once the member chose to leave, so the Back guard does not ask again.
  const leaving = useRef(false);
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
    },
  });
  // Leave after the success render, when the unsaved-changes guard is gone.
  useEffect(() => {
    if (save.isSuccess) leaveRecipeEdit(router, recipeId);
  }, [save.isSuccess, router, recipeId]);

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
    <PageBody className="max-w-3xl pb-12 lg:mx-0">
      {isPending ? (
        <p className="text-sm text-muted-foreground">{t("edit.loading")}</p>
      ) : error || !data ? (
        <p className="text-sm text-destructive">{errorMessage(error)}</p>
      ) : (
        <RecipeContentForm
          key={recipeId}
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
          actions={(getInput, dirty) => (
            <header className="sticky top-0 z-30 -mx-4 border-b bg-background/95 px-4 pt-safe backdrop-blur-xl sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
              {dirty && !save.isSuccess ? <UnsavedChanges leaving={leaving} /> : null}
              <div className="flex min-h-16 items-center justify-between gap-2 py-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="touch"
                  className="-ml-2 px-2 max-[380px]:size-11"
                  onClick={() => {
                    if (dirty && !window.confirm(t("edit.discard"))) return;
                    leaving.current = true;
                    leaveRecipeEdit(router, recipeId);
                  }}
                >
                  <XIcon aria-hidden="true" className="min-[380px]:hidden" />
                  <span className="max-[380px]:sr-only">
                    {t("actions.cancel", { ns: "common" })}
                  </span>
                </Button>
                <h1 className="text-center font-heading text-lg font-semibold leading-5 tracking-tight sm:text-2xl">
                  {t("edit.title")}
                </h1>
                <Button
                  type="button"
                  size="touch"
                  className="max-[380px]:px-2.5"
                  disabled={save.isPending}
                  onClick={(event) => {
                    if (!event.currentTarget.form?.reportValidity()) return;
                    const content = getInput();
                    linkOnly.confirmSave(content, () => save.mutate(content));
                  }}
                >
                  {save.isPending ? <Spinner data-icon="inline-start" /> : null}
                  {t("actions.save", { ns: "common" })}
                </Button>
              </div>
              {save.error ? (
                <p className="pb-3 text-sm text-destructive" role="alert">
                  {errorMessage(save.error)}
                </p>
              ) : null}
            </header>
          )}
        />
      )}
      {linkOnly.dialog}
    </PageBody>
  );
}
