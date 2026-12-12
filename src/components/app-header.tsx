"use client";

import { useQuery } from "@tanstack/react-query";
import { InboxIcon, UtensilsIcon } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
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

export function AppHeader({ memberName }: { memberName?: string | null }) {
  const { data } = usePendingCaptures();
  const drafts = data?.CaptureDrafts?.docs ?? [];
  const processing = drafts.filter(({ status }) => status === "processing").length;

  return (
    <header className="border-b">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-semibold">
          <UtensilsIcon aria-hidden="true" />
          <span>Foodorio</span>
        </Link>
        <div className="flex items-center gap-4 text-sm">
          <Link
            href="/captures"
            className="flex min-h-11 items-center gap-1.5 text-muted-foreground hover:text-foreground"
            data-testid="pending-captures"
          >
            <InboxIcon aria-hidden="true" />
            <span>Captures</span>
            {drafts.length > 0 ? (
              <Badge variant={processing > 0 ? "secondary" : "default"}>
                {drafts.length}
              </Badge>
            ) : null}
          </Link>
          {memberName ? (
            <strong data-testid="active-membership">{memberName}</strong>
          ) : null}
        </div>
      </div>
    </header>
  );
}
