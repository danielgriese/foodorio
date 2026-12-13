"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";

import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { CreateRecipeDocument, type RecipeContentInput } from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";

import { BackLink, PageBody } from "./page-layout";
import { RecipeContentForm } from "./recipe-content-form";

const EMPTY_SOURCE = {};

/** "Write a recipe": a Recipe typed by hand, with no Source link. */
export function RecipeCreateApp() {
  const { t } = useTranslation("recipeForm");
  const { errorMessage } = useServerMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: (variables: { content: RecipeContentInput; addToTryQueue: boolean }) =>
      graphqlClient.request({ document: CreateRecipeDocument, variables }),
    onSuccess: async ({ createRecipe }) => {
      await queryClient.invalidateQueries({ queryKey: ["recipe-library"] });
      router.push(`/recipes/${createRecipe.id}`);
    },
  });

  return (
    <PageBody className="max-w-3xl gap-6 pt-[max(1rem,env(safe-area-inset-top))] pb-10 lg:mx-0 lg:pt-8">
      <div className="flex flex-col gap-1">
        <BackLink href="/captures" className="-mb-1">
          {t("create.back")}
        </BackLink>
        <h1 className="font-heading text-3xl font-semibold tracking-tight">{t("create.title")}</h1>
        <p className="text-muted-foreground">{t("create.intro")}</p>
      </div>
      <RecipeContentForm
        source={EMPTY_SOURCE}
        actions={(getInput) => (
          <div className="flex flex-col gap-3 rounded-3xl bg-secondary p-4 sm:p-5">
            {create.error ? (
              <p className="text-sm text-destructive" role="alert">
                {errorMessage(create.error)}
              </p>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                size="xl"
                disabled={create.isPending}
                onClick={() => create.mutate({ content: getInput(), addToTryQueue: true })}
              >
                {create.isPending ? <Spinner data-icon="inline-start" /> : null}
                {t("actions.saveToTryQueue")}
              </Button>
              <Button
                type="button"
                size="xl"
                variant="outline"
                className="bg-card"
                disabled={create.isPending}
                onClick={() => create.mutate({ content: getInput(), addToTryQueue: false })}
              >
                {t("actions.saveWithoutQueueing")}
              </Button>
              <Link href="/" className={buttonVariants({ variant: "ghost", size: "xl" })}>
                {t("actions.cancel", { ns: "common" })}
              </Link>
            </div>
          </div>
        )}
      />
    </PageBody>
  );
}
