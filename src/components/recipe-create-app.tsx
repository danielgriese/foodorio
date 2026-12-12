"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { CreateRecipeDocument, type RecipeContentInput } from "@/graphql/generated/graphql";
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";

import { PageBody } from "./page-layout";
import { RecipeContentForm } from "./recipe-content-form";

const EMPTY_SOURCE = {};

/** "Write a recipe": a Recipe typed by hand, with no Source link. */
export function RecipeCreateApp() {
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
        <Link
          href="/captures"
          className="-mb-1 flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary"
        >
          ← Captures
        </Link>
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Write a recipe</h1>
        <p className="text-muted-foreground">A family recipe or one you know by heart.</p>
      </div>
      <RecipeContentForm
        source={EMPTY_SOURCE}
        actions={(getInput) => (
          <div className="flex flex-col gap-3 rounded-3xl bg-secondary p-4 sm:p-5">
            {create.error ? (
              <p className="text-sm text-destructive" role="alert">
                {graphqlErrorMessage(create.error)}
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
                Save to Try queue
              </Button>
              <Button
                type="button"
                size="xl"
                variant="outline"
                className="bg-card"
                disabled={create.isPending}
                onClick={() => create.mutate({ content: getInput(), addToTryQueue: false })}
              >
                Save without queueing
              </Button>
              <Link href="/" className={buttonVariants({ variant: "ghost", size: "xl" })}>
                Cancel
              </Link>
            </div>
          </div>
        )}
      />
    </PageBody>
  );
}
