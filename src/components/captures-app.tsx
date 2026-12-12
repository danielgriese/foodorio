"use client";

import { InboxIcon } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";

import { AppHeader, usePendingCaptures } from "./app-header";
import { CaptureEntry } from "./capture-entry";
import { RecipeImage } from "./recipe-image";

const STATUS_LABELS = {
  processing: "Reading…",
  ready: "Ready for review",
  failed: "Needs attention",
} as const;

export function CapturesApp() {
  const { data, error, isPending } = usePendingCaptures();
  const drafts = data?.CaptureDrafts?.docs ?? [];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 py-8 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Captures</h1>
        <CaptureEntry />
        {error ? <p className="text-sm text-destructive">{error.message}</p> : null}
        {isPending ? (
          <p className="text-sm text-muted-foreground">Loading Captures…</p>
        ) : drafts.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <InboxIcon />
              </EmptyMedia>
              <EmptyTitle>Nothing waiting for review</EmptyTitle>
              <EmptyDescription>
                Paste a recipe link above. It appears here while Foodorio reads it.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex flex-col gap-3">
            {drafts.map((draft) => {
              const image =
                draft.image?.sizes?.card?.url ?? draft.image?.url ?? draft.imageUrl;

              return (
                <li key={draft.id} data-testid="capture-draft">
                  <Link
                    href={`/captures/${draft.id}`}
                    className="flex items-center gap-4 rounded-lg border p-3 hover:bg-muted/50"
                  >
                    {image ? (
                      <RecipeImage
                        src={image}
                        alt=""
                        sizes="96px"
                        className="size-20 shrink-0 rounded-md"
                      />
                    ) : (
                      <div className="size-20 shrink-0 rounded-md bg-muted" />
                    )}
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="truncate font-medium">
                        {draft.title || draft.sourceUrl}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {draft.normalizedUrl
                          ? new URL(draft.normalizedUrl).hostname
                          : "Photo Capture"}
                      </span>
                      <span className="flex items-center gap-2">
                        {draft.status === "processing" ? <Spinner /> : null}
                        <Badge
                          variant={
                            draft.status === "failed"
                              ? "destructive"
                              : draft.status === "ready"
                                ? "default"
                                : "secondary"
                          }
                        >
                          {STATUS_LABELS[draft.status]}
                        </Badge>
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
