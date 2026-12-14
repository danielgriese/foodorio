import type * as GraphQLModule from "graphql";
import type { GraphQLEnumType, GraphQLObjectType } from "graphql";
import type { PayloadRequest } from "payload";

import {
  INCLUDE_MODES,
  RECIPE_LIBRARY_SORTS,
  searchRecipeLibrary,
  TOTAL_TIME_RANGES,
  type RecipeLibraryQuery,
} from "../recipes/recipe-library-search";

/** The `recipeLibrarySearch` query: search, filters, facets, and sort. */
export function recipeLibrarySearchQuery(
  GraphQL: typeof GraphQLModule,
  types: { recipe: GraphQLObjectType; view: GraphQLEnumType },
) {
  const {
    GraphQLBoolean,
    GraphQLEnumType: EnumType,
    GraphQLInputObjectType,
    GraphQLInt,
    GraphQLList,
    GraphQLNonNull,
    GraphQLObjectType: ObjectType,
    GraphQLString,
  } = GraphQL;
  const nonNull = <T extends GraphQLModule.GraphQLType>(type: T) =>
    new GraphQLNonNull(type);
  const stringList = new GraphQLList(nonNull(GraphQLString));

  const totalTimeRange = new EnumType({
    name: "RecipeTotalTimeRange",
    values: Object.fromEntries(
      TOTAL_TIME_RANGES.map((range) => [range.toUpperCase(), { value: range }]),
    ),
  });
  const sort = new EnumType({
    name: "RecipeLibrarySort",
    values: {
      MOST_WANTED: { value: RECIPE_LIBRARY_SORTS[0] },
      NEWEST: { value: RECIPE_LIBRARY_SORTS[1] },
      RECENTLY_COOKED: { value: RECIPE_LIBRARY_SORTS[2] },
      SHORTEST_TIME: { value: RECIPE_LIBRARY_SORTS[3] },
      TITLE: { value: RECIPE_LIBRARY_SORTS[4] },
    },
  });
  const includeMode = new EnumType({
    name: "RecipeIncludeMode",
    description:
      "How several included ingredients combine. ANY (default): a Recipe uses at least one, Recipes that use more come first. ALL: a Recipe uses every one.",
    values: Object.fromEntries(
      INCLUDE_MODES.map((mode) => [mode.toUpperCase(), { value: mode }]),
    ),
  });
  const queryInput = new GraphQLInputObjectType({
    name: "RecipeLibraryQueryInput",
    fields: {
      view: { type: nonNull(types.view) },
      text: { type: GraphQLString },
      courses: { type: stringList },
      cuisines: { type: stringList },
      occasions: { type: stringList },
      dishTypes: { type: stringList },
      diets: { type: stringList },
      difficulties: { type: stringList },
      totalTime: { type: totalTimeRange },
      sources: { type: stringList },
      tags: { type: stringList },
      includeIngredients: { type: stringList },
      includeMode: { type: includeMode },
      excludeIngredients: { type: stringList },
      hasImage: { type: GraphQLBoolean },
      cookSoon: { type: GraphQLBoolean },
      folder: {
        type: GraphQLInt,
        description:
          "A Recipe folder id: only Recipes in that folder. Discarded Recipes show only in the Discarded view.",
      },
      plannedOn: {
        type: GraphQLString,
        description:
          "A calendar date, YYYY-MM-DD: only Recipes whose next uncooked Planned Recipe is on that date.",
      },
      sort: { type: sort },
    },
  });
  const facetOption = new ObjectType({
    name: "RecipeLibraryFacetOption",
    fields: {
      value: { type: nonNull(GraphQLString) },
      label: { type: nonNull(GraphQLString) },
      count: { type: nonNull(GraphQLInt) },
    },
  });
  const options = { type: nonNull(new GraphQLList(nonNull(facetOption))) };
  const facets = new ObjectType({
    name: "RecipeLibraryFacets",
    fields: {
      views: options,
      courses: options,
      cuisines: options,
      occasions: options,
      dishTypes: options,
      mainIngredients: options,
      diets: options,
      difficulties: options,
      totalTimes: options,
      sources: options,
      tags: options,
      ingredients: options,
      withImage: { type: nonNull(GraphQLInt) },
      cookSoon: { type: nonNull(GraphQLInt) },
    },
  });
  const result = new ObjectType({
    name: "RecipeLibrarySearchResult",
    fields: {
      totalCount: { type: nonNull(GraphQLInt) },
      recipes: { type: nonNull(new GraphQLList(nonNull(types.recipe))) },
      facets: { type: nonNull(facets) },
    },
  });

  return {
    type: nonNull(result),
    args: {
      query: { type: nonNull(queryInput) },
      visitId: { type: GraphQLString },
      limit: { type: GraphQLInt },
    },
    resolve: (
      _source: unknown,
      {
        query,
        visitId,
        limit,
      }: { query: RecipeLibraryQuery; visitId?: string; limit?: number },
      { req }: { req: PayloadRequest },
    ) => searchRecipeLibrary(req, query, { visitId, limit }),
  };
}
