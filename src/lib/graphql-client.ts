import { GraphQLClient } from "graphql-request";

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL ??
  (process.env.NEXT_PUBLIC_VERCEL_URL
    ? `https://${process.env.NEXT_PUBLIC_VERCEL_URL}`
    : "http://localhost:3000");

const graphqlEndpoint = new URL("/api/graphql", appUrl);

export const graphqlClient = new GraphQLClient(graphqlEndpoint.toString(), {
  credentials: "include",
});
