/* eslint-disable */
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
import { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
export type RecipeJudgmentInput =
  | 'DISCARDED'
  | 'FAVORITE'
  | 'NEUTRAL';

export type RecipeLibraryView =
  | 'ALL'
  | 'COOKED_RECENTLY'
  | 'DISCARDED'
  | 'FAVORITES'
  | 'TRY';

export type Recipe_Judgment =
  | 'discarded'
  | 'favorite'
  | 'neutral';

export type Recipe_TitleLookupStatus =
  | 'failed'
  | 'pending'
  | 'succeeded';

export type RecipeLibraryQueryVariables = Exact<{
  view: RecipeLibraryView;
  visitId: string;
}>;


export type RecipeLibraryQuery = { meProductAccess: { user: { membership: { id: number, displayName: string, household: { id: number } | null } | null } | null } | null, HouseholdMemberships: { docs: Array<{ id: number, displayName: string }> } | null, recipeLibrary: Array<{ id: number, title: string, titleLookupStatus: Recipe_TitleLookupStatus, judgment: Recipe_Judgment, createdAt: unknown, unseen: boolean | null, source: { id: number, url: string, normalizedUrl: string } | null }> };

export type SaveSourceUrlMutationVariables = Exact<{
  url: string;
}>;


export type SaveSourceUrlMutation = { saveSourceUrl: { id: number } };

export type StartTryQueueVisitMutationVariables = Exact<{
  visitId: string;
}>;


export type StartTryQueueVisitMutation = { startTryQueueVisit: boolean };

export type ConfirmCookingMutationVariables = Exact<{
  recipeId: number;
  timeZone: string;
}>;


export type ConfirmCookingMutation = { confirmCooking: { id: number, cookedOn: string, undoToken: string } };

export type UndoCookingMutationVariables = Exact<{
  recipeId: number;
  undoToken: string;
}>;


export type UndoCookingMutation = { undoCooking: { id: number, inTryQueue: boolean } };

export type SetRecipeJudgmentMutationVariables = Exact<{
  recipeId: number;
  judgment: RecipeJudgmentInput;
}>;


export type SetRecipeJudgmentMutation = { setRecipeJudgment: { id: number, judgment: Recipe_Judgment, inTryQueue: boolean } };

export type RecipeDetailQueryVariables = Exact<{
  id: number;
}>;


export type RecipeDetailQuery = { recipe: { id: number, title: string, titleLookupStatus: Recipe_TitleLookupStatus, judgment: Recipe_Judgment, source: { id: number, url: string, normalizedUrl: string } | null } };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}

export const RecipeLibraryDocument = new TypedDocumentString(`
    query RecipeLibrary($view: RecipeLibraryView!, $visitId: String!) {
  meProductAccess {
    user {
      membership {
        id
        displayName
        household {
          id
        }
      }
    }
  }
  HouseholdMemberships(limit: 100, sort: "createdAt") {
    docs {
      id
      displayName
    }
  }
  recipeLibrary(view: $view, visitId: $visitId) {
    id
    title
    titleLookupStatus
    judgment
    createdAt
    unseen
    source {
      id
      url
      normalizedUrl
    }
  }
}
    `) as unknown as TypedDocumentString<RecipeLibraryQuery, RecipeLibraryQueryVariables>;
export const SaveSourceUrlDocument = new TypedDocumentString(`
    mutation SaveSourceUrl($url: String!) {
  saveSourceUrl(url: $url) {
    id
  }
}
    `) as unknown as TypedDocumentString<SaveSourceUrlMutation, SaveSourceUrlMutationVariables>;
export const StartTryQueueVisitDocument = new TypedDocumentString(`
    mutation StartTryQueueVisit($visitId: String!) {
  startTryQueueVisit(visitId: $visitId)
}
    `) as unknown as TypedDocumentString<StartTryQueueVisitMutation, StartTryQueueVisitMutationVariables>;
export const ConfirmCookingDocument = new TypedDocumentString(`
    mutation ConfirmCooking($recipeId: Int!, $timeZone: String!) {
  confirmCooking(recipeId: $recipeId, timeZone: $timeZone) {
    id
    cookedOn
    undoToken
  }
}
    `) as unknown as TypedDocumentString<ConfirmCookingMutation, ConfirmCookingMutationVariables>;
export const UndoCookingDocument = new TypedDocumentString(`
    mutation UndoCooking($recipeId: Int!, $undoToken: String!) {
  undoCooking(recipeId: $recipeId, undoToken: $undoToken) {
    id
    inTryQueue
  }
}
    `) as unknown as TypedDocumentString<UndoCookingMutation, UndoCookingMutationVariables>;
export const SetRecipeJudgmentDocument = new TypedDocumentString(`
    mutation SetRecipeJudgment($recipeId: Int!, $judgment: RecipeJudgmentInput!) {
  setRecipeJudgment(recipeId: $recipeId, judgment: $judgment) {
    id
    judgment
    inTryQueue
  }
}
    `) as unknown as TypedDocumentString<SetRecipeJudgmentMutation, SetRecipeJudgmentMutationVariables>;
export const RecipeDetailDocument = new TypedDocumentString(`
    query RecipeDetail($id: Int!) {
  recipe(id: $id) {
    id
    title
    titleLookupStatus
    judgment
    source {
      id
      url
      normalizedUrl
    }
  }
}
    `) as unknown as TypedDocumentString<RecipeDetailQuery, RecipeDetailQueryVariables>;