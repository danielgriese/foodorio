import type * as GraphQLModule from "graphql";
import type { PayloadRequest } from "payload";

import { type VoiceFilterArgs, voiceFilterRequest } from "../recipes/voice-filter";
import { withMemberErrors } from "./member-errors";

/** The `voiceFilter` mutation: a spoken request → new Recipe library filters. */
export function voiceFilterMutations(GraphQL: typeof GraphQLModule) {
  const { GraphQLEnumType, GraphQLNonNull, GraphQLObjectType, GraphQLString } = GraphQL;
  const string = { type: new GraphQLNonNull(GraphQLString) };

  const status = new GraphQLEnumType({
    name: "VoiceFilterStatus",
    values: {
      APPLIED: { value: "applied" },
      NOTHING_UNDERSTOOD: { value: "nothingUnderstood" },
    },
  });
  const result = new GraphQLObjectType({
    name: "VoiceFilterResult",
    fields: {
      status: { type: new GraphQLNonNull(status) },
      heard: { type: GraphQLString },
      /** The new library URL query (without `?`); null when nothing changed. */
      filters: { type: GraphQLString },
    },
  });

  return withMemberErrors({
    voiceFilter: {
      type: new GraphQLNonNull(result),
      args: { audio: string, mimeType: string, filters: string },
      resolve: (_source: unknown, args: VoiceFilterArgs, { req }: { req: PayloadRequest }) =>
        voiceFilterRequest(req, args),
    },
  });
}
