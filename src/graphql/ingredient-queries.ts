import type * as GraphQLModule from "graphql";
import type { PayloadRequest } from "payload";

import {
  listHouseholdIngredients,
  searchIngredients,
} from "../ingredients/ingredient-queries";

type Context = { req: PayloadRequest };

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
  const ingredientSummary = new GraphQLObjectType({
    name: "IngredientSummary",
    description: "An Ingredient of the shared catalog (label is English).",
    fields: {
      id: { type: nonNull(GraphQLInt) },
      label: { type: nonNull(GraphQLString) },
      labelDe: { type: nonNull(GraphQLString) },
      labelEn: { type: nonNull(GraphQLString) },
      category: { type: nonNull(GraphQLString) },
    },
  });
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
