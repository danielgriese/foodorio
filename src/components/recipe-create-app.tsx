"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { CreateRecipeDocument, type RecipeContentInput } from "@/graphql/generated/graphql";
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";

import { AppHeader } from "./app-header";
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
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 py-8 sm:px-8">
        <h1 className="text-2xl font-semibold tracking-tight">Write a recipe</h1>
        <RecipeContentForm
          source={EMPTY_SOURCE}
          actions={(getInput) => (
            <div className="flex flex-col gap-3 border-t pt-6">
              {create.error ? (
                <p className="text-sm text-destructive" role="alert">
                  {graphqlErrorMessage(create.error)}
                </p>
              ) : null}
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  size="lg"
                  className="min-h-11"
                  disabled={create.isPending}
                  onClick={() => create.mutate({ content: getInput(), addToTryQueue: true })}
                >
                  {create.isPending ? <Spinner data-icon="inline-start" /> : null}
                  Save to Try queue
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  className="min-h-11"
                  disabled={create.isPending}
                  onClick={() => create.mutate({ content: getInput(), addToTryQueue: false })}
                >
                  Save without queueing
                </Button>
                <Link href="/" className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "min-h-11")}>
                  Cancel
                </Link>
              </div>
            </div>
          )}
        />
      </main>
    </div>
  );
}
