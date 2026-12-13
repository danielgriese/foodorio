"use client";

import { ArrowRightIcon, KeyRoundIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { graphqlErrorMessage } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";

import { useCreateShareToken, useMyShareToken, useRemoveShareToken } from "./app-data";
import { CopyField } from "./copy-field";
import { ShortcutSetupGuide } from "./shortcut-setup-guide";

function formatTime(value: string | null | undefined): string {
  if (!value) {
    return "never";
  }
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function ConfirmDialog({
  title,
  description,
  action,
  destructive = false,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  action: string;
  destructive?: boolean;
  pending: boolean;
  error: string | undefined;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel size="touch">Cancel</AlertDialogCancel>
          <AlertDialogAction
            size="touch"
            variant={destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={onConfirm}
          >
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * "Share from iPhone" on the Household screen: the signed-in member's share
 * token for the "Save to Foodorio" Shortcut. The token shows once, right
 * after it is created; afterwards only its created and last-used times show.
 */
export function ShareFromIphone() {
  const status = useMyShareToken();
  const create = useCreateShareToken();
  const remove = useRemoveShareToken();
  const [newToken, setNewToken] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"replace" | "remove" | null>(null);
  const token = status.data;

  const createToken = (onDone?: () => void) =>
    create.mutate(undefined, {
      onSuccess: (created) => {
        setNewToken(created.token);
        onDone?.();
      },
    });

  return (
    <section className="flex flex-col gap-3" aria-labelledby="share-iphone-title">
      <h2 id="share-iphone-title" className="font-heading text-xl font-semibold">
        Share from iPhone
      </h2>
      <div className="flex flex-col gap-4 rounded-2xl bg-card p-4 shadow-card">
        <p className="text-muted-foreground">
          Send Instagram posts and recipe links to Foodorio from your iPhone&apos;s
          share sheet, in one tap. An Apple Shortcut does it with your personal share
          token.
        </p>

        {status.isPending ? (
          <Skeleton className="h-12 w-full rounded-xl" />
        ) : newToken ? (
          <div className="flex flex-col gap-3" data-testid="new-share-token">
            <CopyField label="Your share token" value={newToken} copyLabel="Copy" />
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
              <li>Foodorio shows this token only now. Copy it into the Shortcut.</li>
              <li>
                It can only start Captures for this Household. It cannot read Recipes
                or sign anyone in.
              </li>
              <li>If it gets lost, replace it here and paste the new one.</li>
            </ul>
            <Button
              type="button"
              size="xl"
              variant="outline"
              className="bg-card"
              onClick={() => setNewToken(null)}
            >
              I copied it, hide the token
            </Button>
          </div>
        ) : token ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm" data-testid="share-token-status">
            <dt className="text-muted-foreground">Created</dt>
            <dd>{formatTime(token.createdAt)}</dd>
            <dt className="text-muted-foreground">Last used</dt>
            <dd>{formatTime(token.lastUsedAt)}</dd>
          </dl>
        ) : (
          <p className="text-sm">You have no share token yet.</p>
        )}

        {create.error && !confirm ? (
          <p role="alert" className="text-sm text-destructive">
            {graphqlErrorMessage(create.error)}
          </p>
        ) : null}

        {status.isPending || newToken ? null : token ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              size="xl"
              variant="secondary"
              onClick={() => setConfirm("replace")}
            >
              <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
              Replace token
            </Button>
            <Button
              type="button"
              size="xl"
              variant="ghost"
              className="text-destructive"
              onClick={() => setConfirm("remove")}
            >
              <Trash2Icon data-icon="inline-start" aria-hidden="true" />
              Remove token
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="xl"
            className="self-start"
            disabled={create.isPending}
            onClick={() => createToken()}
          >
            {create.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <KeyRoundIcon data-icon="inline-start" aria-hidden="true" />
            )}
            Create share token
          </Button>
        )}

        <Link
          href="/household/share-setup"
          className={cn(
            buttonVariants({ variant: "link", size: "touch" }),
            "self-start px-0 text-primary",
          )}
        >
          Set up the Shortcut, step by step
          <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
        </Link>

        <details className="group rounded-xl border bg-background p-3" open={Boolean(newToken)}>
          <summary className="min-h-11 cursor-pointer content-center font-medium">
            Show the setup steps here
          </summary>
          <ShortcutSetupGuide token={newToken ?? undefined} className="mt-3" />
        </details>
      </div>

      {confirm === "replace" ? (
        <ConfirmDialog
          title="Replace your share token?"
          description="Your current token stops working at once. Paste the new token into the Shortcut on your iPhone."
          action="Replace token"
          pending={create.isPending}
          error={graphqlErrorMessage(create.error)}
          onConfirm={() => createToken(() => setConfirm(null))}
          onClose={() => setConfirm(null)}
        />
      ) : null}
      {confirm === "remove" ? (
        <ConfirmDialog
          title="Remove your share token?"
          description="The Shortcut on your iPhone stops working at once. You can create a new token later."
          action="Remove token"
          destructive
          pending={remove.isPending}
          error={graphqlErrorMessage(remove.error)}
          onConfirm={() =>
            remove.mutate(undefined, {
              onSuccess: () => setConfirm(null),
            })
          }
          onClose={() => setConfirm(null)}
        />
      ) : null}
    </section>
  );
}
