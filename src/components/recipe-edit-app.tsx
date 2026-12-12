"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  type RecipeContentInput,
  RecipeDetailDocument,
  UpdateRecipeDocument,
} from "@/graphql/generated/graphql";
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";

import { AppHeader } from "./app-header";
import { RecipeContentForm } from "./recipe-content-form";

export function RecipeEditApp({ recipeId }: { recipeId: number }) {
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

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 py-8 sm:px-8">
        <h1 className="text-2xl font-semibold tracking-tight">Edit Recipe</h1>
        {isPending ? (
          <p className="text-sm text-muted-foreground">Loading Recipe…</p>
        ) : error || !data ? (
          <p className="text-sm text-destructive">{graphqlErrorMessage(error)}</p>
        ) : (
          <RecipeContentForm
            source={data.recipe}
            showIngredientMapping
            actions={(getInput) => (
              <div className="flex flex-col gap-3 border-t pt-6">
                {save.error ? (
                  <p className="text-sm text-destructive" role="alert">
                    {graphqlErrorMessage(save.error)}
                  </p>
                ) : null}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    size="lg"
                    className="min-h-11"
                    disabled={save.isPending}
                    onClick={() => save.mutate(getInput())}
                  >
                    {save.isPending ? <Spinner data-icon="inline-start" /> : null}
                    Save changes
                  </Button>
                  <Link
                    href={`/recipes/${recipeId}`}
                    className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "min-h-11")}
                  >
                    Cancel
                  </Link>
                </div>
              </div>
            )}
          />
        )}
      </main>
    </div>
  );
}
