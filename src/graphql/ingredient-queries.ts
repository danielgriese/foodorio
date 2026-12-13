import type * as GraphQLModule from "graphql";
import type { PayloadRequest } from "payload";

import {
  listHouseholdIngredients,
  searchIngredients,
} from "../ingredients/ingredient-queries";
import { suggestRecipeIngredients } from "../ingredients/ingredient-suggestions";
import { withMemberErrors } from "./member-errors";

type Context = { req: PayloadRequest };

/** One IngredientSummary type per GraphQL module: queries and mutations share it. */
const summaryTypes = new WeakMap<object, GraphQLModule.GraphQLObjectType>();

function ingredientSummaryType(GraphQL: typeof GraphQLModule) {
  const known = summaryTypes.get(GraphQL);

  if (known) {
    return known;
  }

  const { GraphQLInt, GraphQLNonNull, GraphQLObjectType, GraphQLString } = GraphQL;
  const type = new GraphQLObjectType({
    name: "IngredientSummary",
    description: "An Ingredient of the shared catalog (label is English).",
    fields: {
      id: { type: new GraphQLNonNull(GraphQLInt) },
      label: { type: new GraphQLNonNull(GraphQLString) },
      labelDe: { type: new GraphQLNonNull(GraphQLString) },
      labelEn: { type: new GraphQLNonNull(GraphQLString) },
      category: { type: new GraphQLNonNull(GraphQLString) },
    },
  });
  summaryTypes.set(GraphQL, type);
  return type;
}

/** Product queries over the Ingredient catalog and the Household's Recipes. */
export function ingredientQueries(GraphQL: typeof GraphQLModule) {
  const {
    GraphQLInt,
    GraphQLList,
    GraphQLNonNull,
    GraphQLObjectType,
    GraphQLString,
  } = GraphQL;
  const nonNull = <T extends GraphQLModule.GraphQLType>(type: T) =>
    new GraphQLNonNull(type);
  const ingredientSummary = ingredientSummaryType(GraphQL);
  const householdIngredient = new GraphQLObjectType({
    name: "HouseholdIngredient",
    description: "An Ingredient used in the Household's Recipes.",
    fields: {
      ingredient: { type: nonNull(ingredientSummary) },
      recipeCount: { type: nonNull(GraphQLInt) },
    },
  });

  return {
    ingredientSearch: {
      type: nonNull(new GraphQLList(nonNull(ingredientSummary))),
      args: {
        query: { type: nonNull(GraphQLString) },
        limit: { type: GraphQLInt },
      },
      resolve: (
        _: unknown,
        { limit, query }: { limit?: number | null; query: string },
        { req }: Context,
      ) => searchIngredients(req, query, limit ?? undefined),
    },
    householdIngredients: {
      type: nonNull(new GraphQLList(nonNull(householdIngredient))),
      resolve: (_: unknown, _args: unknown, { req }: Context) =>
        listHouseholdIngredients(req),
    },
  };
}

/** "Suggest Ingredients" in the mapping panel of an existing Recipe. */
export function ingredientMutations(GraphQL: typeof GraphQLModule) {
  const { GraphQLInt, GraphQLList, GraphQLNonNull, GraphQLObjectType, GraphQLString } = GraphQL;
  const nonNull = <T extends GraphQLModule.GraphQLType>(type: T) => new GraphQLNonNull(type);
  const suggestion = new GraphQLObjectType({
    name: "IngredientSuggestion",
    description: "An unsure model pick for one Recipe ingredient line; a member confirms or rejects it.",
    fields: {
      original: { type: nonNull(GraphQLString) },
      ingredient: { type: nonNull(ingredientSummaryType(GraphQL)) },
    },
  });
  const result = new GraphQLObjectType({
    name: "RecipeIngredientSuggestions",
    fields: {
      mapped: {
        type: nonNull(GraphQLInt),
        description: "Lines mapped and saved now (approved alias or a confident model pick).",
      },
      suggestions: { type: nonNull(new GraphQLList(nonNull(suggestion))) },
    },
  });

  return withMemberErrors({
    suggestRecipeIngredients: {
      type: nonNull(result),
      args: { recipeId: { type: nonNull(GraphQLInt) } },
      resolve: (_: unknown, { recipeId }: { recipeId: number }, { req }: Context) =>
        suggestRecipeIngredients(req, recipeId),
    },
  });
}
