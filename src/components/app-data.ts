"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  MeDocument,
  type RecipeJudgmentInput,
  type RecipeLibraryQueryInput,
  RecipeLibrarySearchDocument,
  SetRecipeJudgmentDocument,
  StartTryQueueVisitDocument,
} from "@/graphql/generated/graphql";
import { graphqlClient } from "@/lib/graphql-client";

export const RECIPE_LIBRARY_QUERY_KEY = ["recipe-library"] as const;

/** The active Household member and the Household's members. */
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () => graphqlClient.request({ document: MeDocument }),
    staleTime: 5 * 60_000,
  });
}

/**
 * One Try queue visit per app load: "New" markers stay visible while the
 * member browses, and clear on the next visit.
 */
let currentVisitId: string | undefined;

function tryQueueVisitId(): string {
  currentVisitId ??= crypto.randomUUID();
  return currentVisitId;
}

export function useTryQueueVisit() {
  const { data } = useQuery({
    queryKey: ["try-queue-visit"],
    queryFn: async () => {
      const visitId = tryQueueVisitId();
      await graphqlClient.request({
        document: StartTryQueueVisitDocument,
        variables: { visitId },
      });
      return visitId;
    },
    staleTime: Infinity,
    gcTime: Infinity,
  });

  return data;
}

/**
 * Searches the Recipe library. A Try queue query waits for the member's
 * Try queue visit so unseen Recipes carry their "New" marker.
 */
export function useRecipeLibrarySearch(
  query: RecipeLibraryQueryInput,
  { limit, enabled = true }: { limit?: number; enabled?: boolean } = {},
) {
  const visitId = useTryQueueVisit();
  const needsVisit = query.view === "TRY";

  return useQuery({
    queryKey: [
      ...RECIPE_LIBRARY_QUERY_KEY,
      query,
      limit ?? null,
      needsVisit ? visitId : null,
    ],
    queryFn: () =>
      graphqlClient.request({
        document: RecipeLibrarySearchDocument,
        variables: {
          query,
          limit,
          visitId: needsVisit ? visitId : undefined,
        },
      }),
    enabled: enabled && (!needsVisit || Boolean(visitId)),
    placeholderData: keepPreviousData,
  });
}

/** Sets a reversible Recipe judgment and refreshes every Recipe view. */
export function useSetRecipeJudgment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      recipeId,
      judgment,
    }: {
      recipeId: number;
      judgment: RecipeJudgmentInput;
    }) =>
      graphqlClient.request({
        document: SetRecipeJudgmentDocument,
        variables: { judgment, recipeId },
      }),
    onSuccess: async (_data, { recipeId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["recipe", recipeId] }),
        queryClient.invalidateQueries({ queryKey: RECIPE_LIBRARY_QUERY_KEY }),
      ]);
    },
  });
}
