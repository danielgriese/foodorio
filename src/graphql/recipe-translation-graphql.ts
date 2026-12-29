import type * as GraphQLModule from "graphql";
import type { PayloadRequest } from "payload";

import { APP_LANGUAGES } from "../recipes/languages";
import {
  recipeTranslationView,
  setMemberLanguage,
  translateRecipeRequest,
} from "../recipes/recipe-translation";
import { withMemberErrors } from "./member-errors";

type Context = { req: PayloadRequest };

/** GraphQL types shared by the translation query and mutations. */
function translationTypes(GraphQL: typeof GraphQLModule) {
  const {
    GraphQLBoolean,
    GraphQLEnumType,
    GraphQLInt,
    GraphQLList,
    GraphQLNonNull,
    GraphQLObjectType,
    GraphQLString,
  } = GraphQL;
  const nonNull = <T extends GraphQLModule.GraphQLType>(type: T) => new GraphQLNonNull(type);
  const listOf = <T extends GraphQLModule.GraphQLType>(type: T) =>
    nonNull(new GraphQLList(nonNull(type)));

  const appLanguage = new GraphQLEnumType({
    name: "AppLanguage",
    description: "The language a Household member reads Recipes in.",
    values: Object.fromEntries(
      APP_LANGUAGES.map((language) => [language.toUpperCase(), { value: language }]),
    ),
  });
  const ingredient = new GraphQLObjectType({
    name: "RecipeTranslationIngredient",
    fields: {
      heading: { type: GraphQLString },
      text: { type: nonNull(GraphQLString) },
      name: { type: GraphQLString },
      qualifiers: { type: GraphQLString },
      keptOriginal: { type: nonNull(GraphQLBoolean) },
    },
  });
  const step = new GraphQLObjectType({
    name: "RecipeTranslationStep",
    fields: {
      heading: { type: GraphQLString },
      text: { type: nonNull(GraphQLString) },
      keptOriginal: { type: nonNull(GraphQLBoolean) },
    },
  });
  const translation = new GraphQLObjectType({
    name: "RecipeTranslationText",
    description: "A stored translation of a Recipe; rows align with the Recipe's rows.",
    fields: {
      language: { type: nonNull(appLanguage) },
      sourceLanguage: { type: GraphQLString },
      title: { type: nonNull(GraphQLString) },
      description: { type: GraphQLString },
      notes: { type: GraphQLString },
      ingredients: { type: listOf(ingredient) },
      steps: { type: listOf(step) },
      translatedAt: { type: nonNull(GraphQLString) },
    },
  });
  const state = new GraphQLObjectType({
    name: "RecipeTranslationState",
    fields: {
      recipeId: { type: nonNull(GraphQLInt) },
      memberLanguage: { type: nonNull(appLanguage) },
      recipeLanguage: { type: GraphQLString },
      canTranslate: { type: nonNull(GraphQLBoolean) },
      translation: { type: translation },
      stale: { type: nonNull(GraphQLBoolean) },
      translating: {
        type: nonNull(GraphQLBoolean),
        description: "The automatic translation of the last save is still running.",
      },
    },
  });
  const status = new GraphQLEnumType({
    name: "TranslateRecipeStatus",
    values: {
      TRANSLATED: { value: "translated" },
      REUSED: { value: "reused" },
      SAME_LANGUAGE: { value: "sameLanguage" },
    },
  });
  const result = new GraphQLObjectType({
    name: "TranslateRecipeResult",
    fields: {
      status: { type: nonNull(status) },
      state: { type: nonNull(state) },
    },
  });

  return { appLanguage, state, result, nonNull, GraphQLInt };
}

const typesByModule = new WeakMap<object, ReturnType<typeof translationTypes>>();

/** One set of types per GraphQL module: the query and the mutations share them. */
function sharedTypes(GraphQL: typeof GraphQLModule) {
  let types = typesByModule.get(GraphQL);
  if (!types) {
    types = translationTypes(GraphQL);
    typesByModule.set(GraphQL, types);
  }
  return types;
}

export function recipeTranslationQueries(GraphQL: typeof GraphQLModule) {
  const { state, nonNull, GraphQLInt } = sharedTypes(GraphQL);

  return withMemberErrors({
    recipeTranslation: {
      type: nonNull(state),
      description: "Translation state of a Recipe for the calling member.",
      args: { recipeId: { type: nonNull(GraphQLInt) } },
      resolve: (_: unknown, { recipeId }: { recipeId: number }, { req }: Context) =>
        recipeTranslationView(req, recipeId),
    },
  });
}

export function recipeTranslationMutations(GraphQL: typeof GraphQLModule) {
  const { appLanguage, result, nonNull, GraphQLInt } = sharedTypes(GraphQL);

  return withMemberErrors({
    translateRecipe: {
      type: nonNull(result),
      description: "Translates the Recipe into the calling member's language, or reuses the stored translation.",
      args: { recipeId: { type: nonNull(GraphQLInt) } },
      resolve: (_: unknown, { recipeId }: { recipeId: number }, { req }: Context) =>
        translateRecipeRequest(req, recipeId),
    },
    setMyLanguage: {
      type: nonNull(appLanguage),
      description: "Sets the calling member's app language.",
      args: { language: { type: nonNull(appLanguage) } },
      resolve: (_: unknown, { language }: { language: string }, { req }: Context) =>
        setMemberLanguage(req, language),
    },
  });
}
