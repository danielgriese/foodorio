import type * as GraphQLModule from "graphql";
import type { GraphQLObjectType } from "graphql";
import type { PayloadRequest } from "payload";

import {
  createRecipeFolder,
  deleteRecipeFolder,
  listRecipeFolders,
  renameRecipeFolder,
  setCaptureDraftFolders,
  setRecipeFolders,
  type RecipeFolderSummary,
} from "../recipes/recipe-folders";
import { withMemberErrors } from "./member-errors";

/**
 * Recipe folders of the caller's Household. A Recipe and a Capture draft
 * return their folders in their own `folders` field.
 */

type Context = { req: PayloadRequest };

export function recipeFolderQueries(GraphQL: typeof GraphQLModule) {
  const { GraphQLInt, GraphQLList, GraphQLNonNull, GraphQLObjectType, GraphQLString } =
    GraphQL;
  const summary = new GraphQLObjectType<RecipeFolderSummary>({
    name: "RecipeFolderSummary",
    fields: {
      id: { type: new GraphQLNonNull(GraphQLInt) },
      name: { type: new GraphQLNonNull(GraphQLString) },
      recipeCount: {
        type: new GraphQLNonNull(GraphQLInt),
        description: "Recipes in the folder. Discarded Recipes do not count.",
      },
    },
  });

  return withMemberErrors({
    recipeFolders: {
      type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(summary))),
      description: "The Household's Recipe folders, A–Z, each with its Recipe count.",
      resolve: (_: unknown, __: unknown, { req }: Context) => listRecipeFolders(req),
    },
  });
}

export function recipeFolderMutations(
  GraphQL: typeof GraphQLModule,
  types: {
    recipe: GraphQLObjectType;
    captureDraft: GraphQLObjectType;
    recipeFolder: GraphQLObjectType;
  },
) {
  const { GraphQLBoolean, GraphQLInt, GraphQLList, GraphQLNonNull, GraphQLString } =
    GraphQL;
  const nonNull = <T extends GraphQLModule.GraphQLType>(type: T) =>
    new GraphQLNonNull(type);
  const folderIds = { type: nonNull(new GraphQLList(nonNull(GraphQLInt))) };

  return withMemberErrors({
    createRecipeFolder: {
      type: nonNull(types.recipeFolder),
      description:
        "Creates a Recipe folder. The name has 1 to 30 characters and is unique in the Household without regard to case.",
      args: { name: { type: nonNull(GraphQLString) } },
      resolve: (_: unknown, { name }: { name: string }, { req }: Context) =>
        createRecipeFolder(req, name),
    },
    renameRecipeFolder: {
      type: nonNull(types.recipeFolder),
      args: {
        folderId: { type: nonNull(GraphQLInt) },
        name: { type: nonNull(GraphQLString) },
      },
      resolve: (
        _: unknown,
        { folderId, name }: { folderId: number; name: string },
        { req }: Context,
      ) => renameRecipeFolder(req, folderId, name),
    },
    deleteRecipeFolder: {
      type: nonNull(GraphQLBoolean),
      description: "Deletes a Recipe folder. Its Recipes stay.",
      args: { folderId: { type: nonNull(GraphQLInt) } },
      resolve: (_: unknown, { folderId }: { folderId: number }, { req }: Context) =>
        deleteRecipeFolder(req, folderId),
    },
    setRecipeFolders: {
      type: nonNull(types.recipe),
      description: "Puts the Recipe in exactly these Recipe folders.",
      args: { recipeId: { type: nonNull(GraphQLInt) }, folderIds },
      resolve: (
        _: unknown,
        { folderIds: ids, recipeId }: { folderIds: number[]; recipeId: number },
        { req }: Context,
      ) => setRecipeFolders(req, recipeId, ids),
    },
    setCaptureDraftFolders: {
      type: nonNull(types.captureDraft),
      description:
        "Sets the Recipe folders of a Capture draft. The Recipe gets them at confirmation.",
      args: { draftId: { type: nonNull(GraphQLInt) }, folderIds },
      resolve: (
        _: unknown,
        { draftId, folderIds: ids }: { draftId: number; folderIds: number[] },
        { req }: Context,
      ) => setCaptureDraftFolders(req, draftId, ids),
    },
  });
}
