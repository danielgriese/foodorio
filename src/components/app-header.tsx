"use client";

import { useQuery } from "@tanstack/react-query";

import { PendingCapturesDocument } from "@/graphql/generated/graphql";
import { graphqlClient } from "@/lib/graphql-client";

export const PENDING_CAPTURES_QUERY_KEY = ["pending-captures"] as const;
const CAPTURE_POLL_INTERVAL_MS = 2000;

/**
 * Shared Capture drafts of the Household. Polls while any draft is still
 * processing, so every screen using it updates live.
 */
export function usePendingCaptures() {
  return useQuery({
    queryKey: PENDING_CAPTURES_QUERY_KEY,
    queryFn: () => graphqlClient.request({ document: PendingCapturesDocument }),
    refetchInterval: ({ state }) =>
      state.data?.CaptureDrafts?.docs.some(({ status }) => status === "processing")
        ? CAPTURE_POLL_INTERVAL_MS
        : 30_000,
  });
}

/**
 * The app shell (src/components/app-shell.tsx) now renders navigation for
 * every screen. Kept as a no-op so screens that still render it keep working.
 * @deprecated Remove the `<AppHeader />` usage.
 */
export function AppHeader(props: { memberName?: string | null }) {
  void props;
  return null;
}
