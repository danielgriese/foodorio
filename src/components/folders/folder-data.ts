"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  CreateRecipeFolderDocument,
  DeleteRecipeFolderDocument,
  RecipeFoldersDocument,
  type RecipeFoldersQuery,
  RenameRecipeFolderDocument,
} from "@/graphql/generated/graphql";
import { graphqlClient } from "@/lib/graphql-client";

import { RECIPE_LIBRARY_QUERY_KEY } from "../app-data";

export type RecipeFolderOption = RecipeFoldersQuery["recipeFolders"][number];

/**
 * A child of the Recipe library key: every change that refreshes the
 * Recipe library (a judgment, a Capture, an edit) refreshes the counts too.
 */
export const RECIPE_FOLDERS_QUERY_KEY = [...RECIPE_LIBRARY_QUERY_KEY, "folders"] as const;

/** The Household's Recipe folders, A–Z, each with its Recipe count. */
export function useRecipeFolders({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: RECIPE_FOLDERS_QUERY_KEY,
    queryFn: async () =>
      (await graphqlClient.request({ document: RecipeFoldersDocument })).recipeFolders,
    enabled,
  });
}

/** A rename or delete shows on every Recipe and Capture draft in the folder. */
function useRefreshFolderUsers() {
  const queryClient = useQueryClient();

  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: RECIPE_LIBRARY_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: ["recipe"] }),
      queryClient.invalidateQueries({ queryKey: ["capture-draft"] }),
    ]);
}

export function useCreateRecipeFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (name: string) =>
      (
        await graphqlClient.request({
          document: CreateRecipeFolderDocument,
          variables: { name },
        })
      ).createRecipeFolder,
    onSuccess: async (folder) => {
      // Show the new folder at once; the refetch confirms the order.
      queryClient.setQueryData<RecipeFolderOption[]>(RECIPE_FOLDERS_QUERY_KEY, (current) =>
        current && !current.some(({ id }) => id === folder.id)
          ? [...current, { id: folder.id, name: folder.name ?? "", recipeCount: 0 }].sort(
              (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
            )
          : current,
      );
      await queryClient.invalidateQueries({ queryKey: RECIPE_FOLDERS_QUERY_KEY });
    },
  });
}

export function useRenameRecipeFolder() {
  const refresh = useRefreshFolderUsers();

  return useMutation({
    mutationFn: ({ folderId, name }: { folderId: number; name: string }) =>
      graphqlClient.request({
        document: RenameRecipeFolderDocument,
        variables: { folderId, name },
      }),
    onSuccess: refresh,
  });
}

export function useDeleteRecipeFolder() {
  const refresh = useRefreshFolderUsers();

  return useMutation({
    mutationFn: (folderId: number) =>
      graphqlClient.request({
        document: DeleteRecipeFolderDocument,
        variables: { folderId },
      }),
    onSuccess: refresh,
  });
}
