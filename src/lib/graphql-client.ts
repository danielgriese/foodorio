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

/** The first GraphQL error message, without graphql-request's request dump. */
export function graphqlErrorMessage(error: unknown): string | undefined {
  if (!error) {
    return undefined;
  }

  const response = (error as { response?: { errors?: { message?: string }[] } })
    .response;

  return (
    response?.errors?.[0]?.message ??
    (error instanceof Error ? error.message : String(error))
  );
}
