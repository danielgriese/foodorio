import type * as GraphQLModule from "graphql";
import type { GraphQLObjectType } from "graphql";
import type { PayloadRequest } from "payload";

import {
  confirmPlannedCooking,
  movePlannedRecipe,
  planRecipe,
  removePlannedRecipe,
} from "../recipes/meal-plan";

type Context = { req: PayloadRequest };

/** Meal plan mutations. Dates are calendar dates, `YYYY-MM-DD`. */
export function mealPlanMutations(
  GraphQL: typeof GraphQLModule,
  types: {
    plannedRecipe: GraphQLObjectType;
    cookingConfirmation: GraphQLObjectType;
  },
) {
  const { GraphQLBoolean, GraphQLInt, GraphQLNonNull, GraphQLString } = GraphQL;
  const int = { type: new GraphQLNonNull(GraphQLInt) };
  const string = { type: new GraphQLNonNull(GraphQLString) };

  return {
    planRecipe: {
      type: new GraphQLNonNull(types.plannedRecipe),
      args: { recipeId: int, date: string },
      resolve: (
        _source: unknown,
        { recipeId, date }: { recipeId: number; date: string },
        { req }: Context,
      ) => planRecipe(req, recipeId, date),
    },
    movePlannedRecipe: {
      type: new GraphQLNonNull(types.plannedRecipe),
      args: { plannedRecipeId: int, date: string },
      resolve: (
        _source: unknown,
        { plannedRecipeId, date }: { plannedRecipeId: number; date: string },
        { req }: Context,
      ) => movePlannedRecipe(req, plannedRecipeId, date),
    },
    removePlannedRecipe: {
      type: new GraphQLNonNull(GraphQLBoolean),
      args: { plannedRecipeId: int },
      resolve: (
        _source: unknown,
        { plannedRecipeId }: { plannedRecipeId: number },
        { req }: Context,
      ) => removePlannedRecipe(req, plannedRecipeId),
    },
    confirmPlannedCooking: {
      type: new GraphQLNonNull(types.cookingConfirmation),
      args: { plannedRecipeId: int, timeZone: string },
      resolve: (
        _source: unknown,
        { plannedRecipeId, timeZone }: { plannedRecipeId: number; timeZone: string },
        { req }: Context,
      ) => confirmPlannedCooking(req, plannedRecipeId, timeZone),
    },
  };
}
