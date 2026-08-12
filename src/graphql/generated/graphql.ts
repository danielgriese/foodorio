/* eslint-disable */
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
import { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
export type RecipeLibraryQueryVariables = Exact<{ [key: string]: never; }>;


export type RecipeLibraryQuery = { meProductAccess: { user: { membership: { id: number, displayName: string, household: { id: number } | null } | null } | null } | null, HouseholdMemberships: { docs: Array<{ id: number, displayName: string }> } | null };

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
    query RecipeLibrary {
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
}
    `) as unknown as TypedDocumentString<RecipeLibraryQuery, RecipeLibraryQueryVariables>;