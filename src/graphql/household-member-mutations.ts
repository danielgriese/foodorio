import type * as GraphQLModule from "graphql";
import type { PayloadRequest } from "payload";

import {
  addHouseholdMember,
  regenerateMemberAccessLink,
  removeHouseholdMember,
  type MemberAccessLink,
} from "../household/household-members";
import { withMemberErrors } from "./member-errors";

type Context = { req: PayloadRequest };

/** Product mutations for the members of the caller's own Household. */
export function householdMemberMutations(GraphQL: typeof GraphQLModule) {
  const {
    GraphQLBoolean,
    GraphQLInt,
    GraphQLNonNull,
    GraphQLObjectType,
    GraphQLString,
  } = GraphQL;
  const nonNull = <T extends GraphQLModule.GraphQLType>(type: T) =>
    new GraphQLNonNull(type);

  const memberAccessLink = new GraphQLObjectType<MemberAccessLink>({
    name: "MemberAccessLink",
    description:
      "A Household member's new access link. Returned once; Foodorio does not show it again.",
    fields: {
      membershipId: { type: nonNull(GraphQLInt) },
      displayName: { type: nonNull(GraphQLString) },
      accessPath: {
        type: nonNull(GraphQLString),
        description: "Path of the link on this app's origin: /enter/<access key>.",
        resolve: ({ accessKey }) => `/enter/${encodeURIComponent(accessKey)}`,
      },
    },
  });

  return withMemberErrors({
    addHouseholdMember: {
      type: nonNull(memberAccessLink),
      description: "Adds a member to the caller's Household.",
      args: { displayName: { type: nonNull(GraphQLString) } },
      resolve: (
        _: unknown,
        { displayName }: { displayName: string },
        { req }: Context,
      ) => addHouseholdMember(req, displayName),
    },
    regenerateMemberAccessLink: {
      type: nonNull(memberAccessLink),
      description:
        "Replaces a member's access link. The old link and that member's sessions stop working.",
      args: { membershipId: { type: nonNull(GraphQLInt) } },
      resolve: (
        _: unknown,
        { membershipId }: { membershipId: number },
        { req }: Context,
      ) => regenerateMemberAccessLink(req, membershipId),
    },
    removeHouseholdMember: {
      type: nonNull(GraphQLBoolean),
      description:
        "Ends another member's Household membership. Their Recipes and Cookings stay.",
      args: { membershipId: { type: nonNull(GraphQLInt) } },
      resolve: (
        _: unknown,
        { membershipId }: { membershipId: number },
        { req }: Context,
      ) => removeHouseholdMember(req, membershipId),
    },
  });
}
