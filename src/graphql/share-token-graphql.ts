import type * as GraphQLModule from "graphql";
import type { PayloadRequest } from "payload";

import {
  createShareToken,
  removeShareToken,
  shareTokenStatus,
  type NewShareToken,
  type ShareTokenStatus,
} from "../capture/share-tokens";
import { withMemberErrors } from "./member-errors";

/**
 * The signed-in member's own share token for the iPhone Shortcut. A member
 * sees and changes only their own token; the token itself is returned only
 * by createShareToken.
 */

type Context = { req: PayloadRequest };

function statusFields(GraphQL: typeof GraphQLModule) {
  return {
    createdAt: { type: new GraphQL.GraphQLNonNull(GraphQL.GraphQLString) },
    lastUsedAt: { type: GraphQL.GraphQLString },
  };
}

export function shareTokenQueries(GraphQL: typeof GraphQLModule) {
  const shareTokenStatusType = new GraphQL.GraphQLObjectType<ShareTokenStatus>({
    name: "ShareTokenStatus",
    description: "When the member's share token was created and last used.",
    fields: statusFields(GraphQL),
  });

  return withMemberErrors({
    myShareToken: {
      type: shareTokenStatusType,
      description: "The signed-in member's share token, without the token; null if none.",
      resolve: (_: unknown, __: unknown, { req }: Context) => shareTokenStatus(req),
    },
  });
}

export function shareTokenMutations(GraphQL: typeof GraphQLModule) {
  const { GraphQLBoolean, GraphQLNonNull, GraphQLObjectType, GraphQLString } = GraphQL;
  const newShareTokenType = new GraphQLObjectType<NewShareToken>({
    name: "NewShareToken",
    description: "A new share token. Returned once; Foodorio keeps only its hash.",
    fields: { ...statusFields(GraphQL), token: { type: new GraphQLNonNull(GraphQLString) } },
  });

  return withMemberErrors({
    createShareToken: {
      type: new GraphQLNonNull(newShareTokenType),
      description: "Creates the signed-in member's share token. An existing token stops working.",
      resolve: (_: unknown, __: unknown, { req }: Context) => createShareToken(req),
    },
    removeShareToken: {
      type: new GraphQLNonNull(GraphQLBoolean),
      description: "Removes the signed-in member's share token. The Shortcut stops working.",
      resolve: (_: unknown, __: unknown, { req }: Context) => removeShareToken(req),
    },
  });
}
