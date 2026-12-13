"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  AddHouseholdMemberDocument,
  CreateShareTokenDocument,
  MeDocument,
  MyShareTokenDocument,
  type RecipeJudgmentInput,
  type RecipeLibraryQueryInput,
  RecipeLibrarySearchDocument,
  RegenerateMemberAccessLinkDocument,
  RemoveHouseholdMemberDocument,
  RemoveShareTokenDocument,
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
    // Signed out answers "Forbidden"; retrying would only delay the sign-in screen.
    retry: false,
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

/**
 * Household member management. A new access link exists only in the mutation
 * result: Foodorio does not show it again, so the caller must display it.
 */
export function useAddHouseholdMember() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (displayName: string) =>
      (
        await graphqlClient.request({
          document: AddHouseholdMemberDocument,
          variables: { displayName },
        })
      ).addHouseholdMember,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
  });
}

export function useRegenerateMemberAccessLink() {
  return useMutation({
    mutationFn: async (membershipId: number) =>
      (
        await graphqlClient.request({
          document: RegenerateMemberAccessLinkDocument,
          variables: { membershipId },
        })
      ).regenerateMemberAccessLink,
  });
}

export function useRemoveHouseholdMember() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (membershipId: number) =>
      graphqlClient.request({
        document: RemoveHouseholdMemberDocument,
        variables: { membershipId },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
  });
}

const SHARE_TOKEN_QUERY_KEY = ["share-token"] as const;

/** The signed-in member's share token (created and last-used times, never the token). */
export function useMyShareToken() {
  return useQuery({
    queryKey: SHARE_TOKEN_QUERY_KEY,
    queryFn: async () =>
      (await graphqlClient.request({ document: MyShareTokenDocument })).myShareToken ?? null,
  });
}

/** Creates or replaces the member's share token. The token exists only in this result. */
export function useCreateShareToken() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () =>
      (await graphqlClient.request({ document: CreateShareTokenDocument })).createShareToken,
    onSuccess: ({ createdAt, lastUsedAt }) =>
      queryClient.setQueryData(SHARE_TOKEN_QUERY_KEY, { createdAt, lastUsedAt }),
  });
}

export function useRemoveShareToken() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => graphqlClient.request({ document: RemoveShareTokenDocument }),
    onSuccess: () => queryClient.setQueryData(SHARE_TOKEN_QUERY_KEY, null),
  });
}
