import type * as GraphQLModule from "graphql";
import type { GraphQLObjectType } from "graphql";
import { APIError, type PayloadRequest } from "payload";

import {
  captureRecipeSource,
  confirmCapture,
  deleteCapture,
  retryCapture,
  submitCapture,
  updateRecipeContent,
} from "../capture/capture-drafts";
import {
  createManualRecipe,
  providePastedText,
  submitPageCapture,
  submitTextCapture,
} from "../capture/capture-inputs";
import { RECIPE_DIETS, RECIPE_DIFFICULTIES } from "../recipes/recipe-content";
import type { PartialRecipeContent } from "../recipes/recipe-content";

type Context = { req: PayloadRequest };

type Resolver = (...args: never[]) => unknown;

/**
 * Capture operations throw plain Errors with member-readable messages.
 * Payload hides the message of any error without a status ("Something went
 * wrong."), so these are re-thrown as 400 errors that keep their message.
 */
function withMemberErrors<Fields extends Record<string, { resolve: Resolver }>>(
  fields: Fields,
): Fields {
  return Object.fromEntries(
    Object.entries(fields).map(([name, field]) => [
      name,
      {
        ...field,
        resolve: async (...args: never[]) => {
          try {
            return await field.resolve(...args);
          } catch (error) {
            if (error instanceof Error && !("status" in error)) {
              throw new APIError(error.message, 400, undefined, true);
            }
            throw error;
          }
        },
      },
    ]),
  ) as Fields;
}

/** Product mutations for Capture drafts and Recipe editing. */
export function captureMutations(
  GraphQL: typeof GraphQLModule,
  types: { recipe: GraphQLObjectType; captureDraft: GraphQLObjectType },
) {
  const {
    GraphQLBoolean,
    GraphQLEnumType,
    GraphQLFloat,
    GraphQLInputObjectType,
    GraphQLInt,
    GraphQLList,
    GraphQLNonNull,
    GraphQLObjectType: ObjectType,
    GraphQLString,
  } = GraphQL;
  const nonNull = <T extends GraphQLModule.GraphQLType>(type: T) =>
    new GraphQLNonNull(type);

  const recipeDietInput = new GraphQLEnumType({
    name: "RecipeDietInput",
    values: Object.fromEntries(RECIPE_DIETS.map((diet) => [diet, { value: diet }])),
  });
  const recipeDifficultyInput = new GraphQLEnumType({
    name: "RecipeDifficultyInput",
    values: Object.fromEntries(
      RECIPE_DIFFICULTIES.map((difficulty) => [difficulty, { value: difficulty }]),
    ),
  });
  const ingredientSourceInput = new GraphQLEnumType({
    name: "RecipeIngredientSourceInput",
    values: { MEMBER: { value: "member" } },
  });
  const ingredientInput = new GraphQLInputObjectType({
    name: "RecipeIngredientInput",
    description:
      "Send only `original` to let Foodorio parse the line; send the parsed fields to keep them.",
    fields: {
      heading: { type: GraphQLString },
      original: { type: nonNull(GraphQLString) },
      quantity: { type: GraphQLFloat },
      quantityMax: { type: GraphQLFloat },
      unit: { type: GraphQLString },
      name: { type: GraphQLString },
      qualifiers: { type: GraphQLString },
      ingredient: {
        type: GraphQLInt,
        description:
          "A Household member's chosen Ingredient id. Only used with ingredientSource MEMBER; null clears the mapping.",
      },
      ingredientSource: { type: ingredientSourceInput },
    },
  });
  const stepInput = new GraphQLInputObjectType({
    name: "RecipeStepInput",
    fields: {
      heading: { type: GraphQLString },
      text: { type: nonNull(GraphQLString) },
    },
  });
  const recipeContentInput = new GraphQLInputObjectType({
    name: "RecipeContentInput",
    fields: {
      title: { type: nonNull(GraphQLString) },
      description: { type: GraphQLString },
      imageUrl: { type: GraphQLString },
      servings: { type: GraphQLInt },
      yieldText: { type: GraphQLString },
      prepTimeMinutes: { type: GraphQLInt },
      cookTimeMinutes: { type: GraphQLInt },
      totalTimeMinutes: { type: GraphQLInt },
      ingredients: { type: nonNull(new GraphQLList(nonNull(ingredientInput))) },
      steps: { type: nonNull(new GraphQLList(nonNull(stepInput))) },
      tags: { type: new GraphQLList(nonNull(GraphQLString)) },
      course: { type: GraphQLString },
      cuisine: { type: GraphQLString },
      diets: { type: new GraphQLList(nonNull(recipeDietInput)) },
      difficulty: { type: recipeDifficultyInput },
      notes: { type: GraphQLString },
      publisher: { type: GraphQLString },
      creatorName: { type: GraphQLString },
      instructionsHandoff: { type: GraphQLBoolean },
    },
  });
  const captureSubmission = new ObjectType({
    name: "CaptureSubmission",
    description: "Exactly one of draftId (review this draft) or recipeId (already saved) is set.",
    fields: {
      draftId: { type: GraphQLInt },
      recipeId: { type: GraphQLInt },
    },
  });

  return withMemberErrors({
    submitCapture: {
      type: nonNull(captureSubmission),
      args: { url: { type: nonNull(GraphQLString) } },
      resolve: (_: unknown, { url }: { url: string }, { req }: Context) =>
        submitCapture(req, url),
    },
    captureRecipeSource: {
      type: nonNull(captureSubmission),
      args: { recipeId: { type: nonNull(GraphQLInt) } },
      resolve: (_: unknown, { recipeId }: { recipeId: number }, { req }: Context) =>
        captureRecipeSource(req, recipeId),
    },
    retryCapture: {
      type: nonNull(types.captureDraft),
      args: { draftId: { type: nonNull(GraphQLInt) } },
      resolve: (_: unknown, { draftId }: { draftId: number }, { req }: Context) =>
        retryCapture(req, draftId),
    },
    deleteCapture: {
      type: nonNull(GraphQLBoolean),
      args: { draftId: { type: nonNull(GraphQLInt) } },
      resolve: (_: unknown, { draftId }: { draftId: number }, { req }: Context) =>
        deleteCapture(req, draftId),
    },
    confirmCapture: {
      type: nonNull(types.recipe),
      args: {
        draftId: { type: nonNull(GraphQLInt) },
        content: { type: nonNull(recipeContentInput) },
        addToTryQueue: { type: nonNull(GraphQLBoolean) },
        heroPhotoId: {
          type: GraphQLInt,
          description: "Photo Captures: the draft photo to use as Recipe image (null: none).",
        },
        sourcePage: {
          type: GraphQLString,
          description: "Photo Captures: the book or magazine page(s).",
        },
      },
      resolve: (
        _: unknown,
        {
          addToTryQueue,
          content,
          draftId,
          heroPhotoId,
          sourcePage,
        }: {
          addToTryQueue: boolean;
          content: PartialRecipeContent;
          draftId: number;
          heroPhotoId?: number | null;
          sourcePage?: string | null;
        },
        { req }: Context,
      ) => confirmCapture(req, draftId, content, { addToTryQueue, heroPhotoId, sourcePage }),
    },
    submitTextCapture: {
      type: nonNull(captureSubmission),
      description: "Pasted recipe text, optionally with the Source URL it came from.",
      args: {
        text: { type: nonNull(GraphQLString) },
        url: { type: GraphQLString },
      },
      resolve: (
        _: unknown,
        { text, url }: { text: string; url?: string | null },
        { req }: Context,
      ) => submitTextCapture(req, text, url),
    },
    submitPageCapture: {
      type: nonNull(captureSubmission),
      description: "A recipe page sent by the member's own browser (bookmarklet).",
      args: {
        url: { type: nonNull(GraphQLString) },
        html: { type: nonNull(GraphQLString) },
        image: {
          type: GraphQLString,
          description: "The recipe image as a data: URL, read by the member's browser.",
        },
        imageUrl: { type: GraphQLString, description: "Where `image` was read from." },
      },
      resolve: (
        _: unknown,
        {
          html,
          image,
          imageUrl,
          url,
        }: { html: string; image?: string | null; imageUrl?: string | null; url: string },
        { req }: Context,
      ) =>
        submitPageCapture(
          req,
          url,
          html,
          image ? { dataUrl: image, url: imageUrl ?? null } : null,
        ),
    },
    providePastedText: {
      type: nonNull(types.captureDraft),
      description: "Reads a draft again from pasted text (e.g. when its link was blocked).",
      args: {
        draftId: { type: nonNull(GraphQLInt) },
        text: { type: nonNull(GraphQLString) },
      },
      resolve: (
        _: unknown,
        { draftId, text }: { draftId: number; text: string },
        { req }: Context,
      ) => providePastedText(req, draftId, text),
    },
    createRecipe: {
      type: nonNull(types.recipe),
      description: "A Recipe written by hand, without a Source link.",
      args: {
        content: { type: nonNull(recipeContentInput) },
        addToTryQueue: { type: nonNull(GraphQLBoolean) },
      },
      resolve: (
        _: unknown,
        { addToTryQueue, content }: { addToTryQueue: boolean; content: PartialRecipeContent },
        { req }: Context,
      ) => createManualRecipe(req, content, { addToTryQueue }),
    },
    updateRecipe: {
      type: nonNull(types.recipe),
      args: {
        recipeId: { type: nonNull(GraphQLInt) },
        content: { type: nonNull(recipeContentInput) },
      },
      resolve: (
        _: unknown,
        { content, recipeId }: { content: PartialRecipeContent; recipeId: number },
        { req }: Context,
      ) => updateRecipeContent(req, recipeId, content),
    },
  });
}
