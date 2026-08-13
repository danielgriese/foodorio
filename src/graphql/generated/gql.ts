/* eslint-disable */
import * as types from './graphql';



/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "query RecipeLibrary($view: RecipeLibraryView!, $visitId: String!) {\n  meProductAccess {\n    user {\n      membership {\n        id\n        displayName\n        household {\n          id\n        }\n      }\n    }\n  }\n  HouseholdMemberships(limit: 100, sort: \"createdAt\") {\n    docs {\n      id\n      displayName\n    }\n  }\n  recipeLibrary(view: $view, visitId: $visitId) {\n    id\n    title\n    titleLookupStatus\n    judgment\n    createdAt\n    unseen\n    source {\n      id\n      url\n      normalizedUrl\n    }\n  }\n}\n\nmutation SaveSourceUrl($url: String!) {\n  saveSourceUrl(url: $url) {\n    id\n  }\n}\n\nmutation StartTryQueueVisit($visitId: String!) {\n  startTryQueueVisit(visitId: $visitId)\n}\n\nmutation ConfirmCooking($recipeId: Int!, $timeZone: String!) {\n  confirmCooking(recipeId: $recipeId, timeZone: $timeZone) {\n    id\n    cookedOn\n    undoToken\n  }\n}\n\nmutation UndoCooking($recipeId: Int!, $undoToken: String!) {\n  undoCooking(recipeId: $recipeId, undoToken: $undoToken) {\n    id\n    inTryQueue\n  }\n}\n\nmutation SetRecipeJudgment($recipeId: Int!, $judgment: RecipeJudgmentInput!) {\n  setRecipeJudgment(recipeId: $recipeId, judgment: $judgment) {\n    id\n    judgment\n    inTryQueue\n  }\n}\n\nquery RecipeDetail($id: Int!) {\n  recipe(id: $id) {\n    id\n    title\n    titleLookupStatus\n    judgment\n    source {\n      id\n      url\n      normalizedUrl\n    }\n  }\n}": typeof types.RecipeLibraryDocument,
};
const documents: Documents = {
    "query RecipeLibrary($view: RecipeLibraryView!, $visitId: String!) {\n  meProductAccess {\n    user {\n      membership {\n        id\n        displayName\n        household {\n          id\n        }\n      }\n    }\n  }\n  HouseholdMemberships(limit: 100, sort: \"createdAt\") {\n    docs {\n      id\n      displayName\n    }\n  }\n  recipeLibrary(view: $view, visitId: $visitId) {\n    id\n    title\n    titleLookupStatus\n    judgment\n    createdAt\n    unseen\n    source {\n      id\n      url\n      normalizedUrl\n    }\n  }\n}\n\nmutation SaveSourceUrl($url: String!) {\n  saveSourceUrl(url: $url) {\n    id\n  }\n}\n\nmutation StartTryQueueVisit($visitId: String!) {\n  startTryQueueVisit(visitId: $visitId)\n}\n\nmutation ConfirmCooking($recipeId: Int!, $timeZone: String!) {\n  confirmCooking(recipeId: $recipeId, timeZone: $timeZone) {\n    id\n    cookedOn\n    undoToken\n  }\n}\n\nmutation UndoCooking($recipeId: Int!, $undoToken: String!) {\n  undoCooking(recipeId: $recipeId, undoToken: $undoToken) {\n    id\n    inTryQueue\n  }\n}\n\nmutation SetRecipeJudgment($recipeId: Int!, $judgment: RecipeJudgmentInput!) {\n  setRecipeJudgment(recipeId: $recipeId, judgment: $judgment) {\n    id\n    judgment\n    inTryQueue\n  }\n}\n\nquery RecipeDetail($id: Int!) {\n  recipe(id: $id) {\n    id\n    title\n    titleLookupStatus\n    judgment\n    source {\n      id\n      url\n      normalizedUrl\n    }\n  }\n}": types.RecipeLibraryDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "query RecipeLibrary($view: RecipeLibraryView!, $visitId: String!) {\n  meProductAccess {\n    user {\n      membership {\n        id\n        displayName\n        household {\n          id\n        }\n      }\n    }\n  }\n  HouseholdMemberships(limit: 100, sort: \"createdAt\") {\n    docs {\n      id\n      displayName\n    }\n  }\n  recipeLibrary(view: $view, visitId: $visitId) {\n    id\n    title\n    titleLookupStatus\n    judgment\n    createdAt\n    unseen\n    source {\n      id\n      url\n      normalizedUrl\n    }\n  }\n}\n\nmutation SaveSourceUrl($url: String!) {\n  saveSourceUrl(url: $url) {\n    id\n  }\n}\n\nmutation StartTryQueueVisit($visitId: String!) {\n  startTryQueueVisit(visitId: $visitId)\n}\n\nmutation ConfirmCooking($recipeId: Int!, $timeZone: String!) {\n  confirmCooking(recipeId: $recipeId, timeZone: $timeZone) {\n    id\n    cookedOn\n    undoToken\n  }\n}\n\nmutation UndoCooking($recipeId: Int!, $undoToken: String!) {\n  undoCooking(recipeId: $recipeId, undoToken: $undoToken) {\n    id\n    inTryQueue\n  }\n}\n\nmutation SetRecipeJudgment($recipeId: Int!, $judgment: RecipeJudgmentInput!) {\n  setRecipeJudgment(recipeId: $recipeId, judgment: $judgment) {\n    id\n    judgment\n    inTryQueue\n  }\n}\n\nquery RecipeDetail($id: Int!) {\n  recipe(id: $id) {\n    id\n    title\n    titleLookupStatus\n    judgment\n    source {\n      id\n      url\n      normalizedUrl\n    }\n  }\n}"): typeof import('./graphql').RecipeLibraryDocument;


export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}
