"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  CreateRecipeFolderDocument,
  DeleteRecipeFolderDocument,
  RecipeFoldersDocument,
  type RecipeFoldersQuery,
  type CaptureDraftDetailQuery,
  type RecipeDetailQuery,
  RenameRecipeFolderDocument,
  SetCaptureDraftFoldersDocument,
  SetRecipeFoldersDocument,
} from "@/graphql/generated/graphql";
import { useUiLanguage } from "@/i18n/format";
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
  const language = useUiLanguage();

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
              (a, b) => a.name.localeCompare(b.name, language, { sensitivity: "base" }),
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

/** The chosen folders with their names, from the loaded folder list. */
function chosenFolders(
  all: RecipeFolderOption[] | undefined,
  folderIds: number[],
): { id: number; name: string }[] {
  return (all ?? [])
    .filter(({ id }) => folderIds.includes(id))
    .map(({ id, name }) => ({ id, name }));
}

/**
 * Puts a Recipe in exactly these folders. The Recipe detail shows the change
 * at once (the sheet has no Save button); an error takes it back.
 */
export function useSetRecipeFolders(recipeId: number) {
  const queryClient = useQueryClient();
  const queryKey = ["recipe", recipeId];

  return useMutation({
    mutationFn: (folderIds: number[]) =>
      graphqlClient.request({
        document: SetRecipeFoldersDocument,
        variables: { recipeId, folderIds },
      }),
    onMutate: async (folderIds) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<RecipeDetailQuery>(queryKey);
      const folders = chosenFolders(
        queryClient.getQueryData<RecipeFolderOption[]>(RECIPE_FOLDERS_QUERY_KEY),
        folderIds,
      );

      queryClient.setQueryData<RecipeDetailQuery>(queryKey, (current) =>
        current ? { ...current, recipe: { ...current.recipe, folders } } : current,
      );

      return { previous };
    },
    onError: (_error, _folderIds, context) => {
      queryClient.setQueryData(queryKey, context?.previous);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: RECIPE_LIBRARY_QUERY_KEY }),
      ]),
  });
}

/** The folders a member chooses in the Capture review, saved with the draft. */
export function useSetCaptureDraftFolders(draftId: number) {
  const queryClient = useQueryClient();
  const queryKey = ["capture-draft", draftId];

  return useMutation({
    mutationFn: (folderIds: number[]) =>
      graphqlClient.request({
        document: SetCaptureDraftFoldersDocument,
        variables: { draftId, folderIds },
      }),
    onMutate: async (folderIds) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<CaptureDraftDetailQuery>(queryKey);
      const folders = chosenFolders(
        queryClient.getQueryData<RecipeFolderOption[]>(RECIPE_FOLDERS_QUERY_KEY),
        folderIds,
      );

      queryClient.setQueryData<CaptureDraftDetailQuery>(queryKey, (current) =>
        current?.CaptureDraft
          ? { ...current, CaptureDraft: { ...current.CaptureDraft, folders } }
          : current,
      );

      return { previous };
    },
    onError: (_error, _folderIds, context) => {
      queryClient.setQueryData(queryKey, context?.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}
