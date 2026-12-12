import type * as GraphQLModule from "graphql";
import type { GraphQLObjectType } from "graphql";
import type { PayloadRequest } from "payload";

import {
  captureRecipeSource,
  confirmCapture,
  deleteCapture,
  retryCapture,
  submitCapture,
  updateRecipeContent,
} from "../capture/capture-drafts";
import { RECIPE_DIETS, RECIPE_DIFFICULTIES } from "../recipes/recipe-content";
import type { PartialRecipeContent } from "../recipes/recipe-content";

type Context = { req: PayloadRequest };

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

  return {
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
      },
      resolve: (
        _: unknown,
        {
          addToTryQueue,
          content,
          draftId,
        }: { addToTryQueue: boolean; content: PartialRecipeContent; draftId: number },
        { req }: Context,
      ) => confirmCapture(req, draftId, content, { addToTryQueue }),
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
  };
}
