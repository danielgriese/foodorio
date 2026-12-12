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

import { PageBody } from "./page-layout";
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
    <PageBody className="max-w-3xl gap-6 pt-[max(1rem,env(safe-area-inset-top))] pb-10 lg:mx-0 lg:pt-8">
        <div className="flex flex-col gap-1">
          <Link
            href={`/recipes/${recipeId}`}
            className="flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary"
          >
            ← Recipe
          </Link>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">Edit Recipe</h1>
        </div>
        {isPending ? (
          <p className="text-sm text-muted-foreground">Loading Recipe…</p>
        ) : error || !data ? (
          <p className="text-sm text-destructive">{graphqlErrorMessage(error)}</p>
        ) : (
          <RecipeContentForm
            source={data.recipe}
            actions={(getInput) => (
              <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex flex-col gap-3 border-t bg-background/95 px-4 pt-4 pb-3 backdrop-blur-xl sm:mx-0 sm:rounded-2xl sm:border lg:bottom-4">
                {save.error ? (
                  <p className="text-sm text-destructive" role="alert">
                    {graphqlErrorMessage(save.error)}
                  </p>
                ) : null}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    size="xl"
                    disabled={save.isPending}
                    onClick={() => save.mutate(getInput())}
                  >
                    {save.isPending ? <Spinner data-icon="inline-start" /> : null}
                    Save changes
                  </Button>
                  <Link
                    href={`/recipes/${recipeId}`}
                    className={cn(buttonVariants({ variant: "ghost", size: "xl" }))}
                  >
                    Cancel
                  </Link>
                </div>
              </div>
            )}
          />
        )}
    </PageBody>
  );
}
