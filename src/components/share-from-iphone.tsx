"use client";

import { ArrowRightIcon, KeyRoundIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";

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
import { formatDate, useUiLanguage } from "@/i18n/format";
import { useServerMessage } from "@/i18n/use-server-message";
import { cn } from "@/lib/utils";

import { useCreateShareToken, useMyShareToken, useRemoveShareToken } from "./app-data";
import { CopyField } from "./copy-field";
import { ShortcutSetupGuide } from "./shortcut-setup-guide";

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
  const { t } = useTranslation("common");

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
          <AlertDialogCancel size="touch">{t("actions.cancel")}</AlertDialogCancel>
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
  const { t } = useTranslation("household");
  const language = useUiLanguage();
  const { errorMessage } = useServerMessage();
  const status = useMyShareToken();
  const create = useCreateShareToken();
  const remove = useRemoveShareToken();
  const [newToken, setNewToken] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"replace" | "remove" | null>(null);
  const token = status.data;
  const formatTime = (value: string | null | undefined): string =>
    value
      ? formatDate(value, language, { dateStyle: "medium", timeStyle: "short" })
      : t("share.never");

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
        {t("share.title")}
      </h2>
      <div className="flex flex-col gap-4 rounded-2xl bg-card p-4 shadow-card">
        <p className="text-muted-foreground">{t("share.intro")}</p>

        {status.isPending ? (
          <Skeleton className="h-12 w-full rounded-xl" />
        ) : newToken ? (
          <div className="flex flex-col gap-3" data-testid="new-share-token">
            <CopyField label={t("share.tokenLabel")} value={newToken} />
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
              <li>{t("share.shownOnce")}</li>
              <li>{t("share.scope")}</li>
              <li>{t("share.lost")}</li>
            </ul>
            <Button
              type="button"
              size="xl"
              variant="outline"
              className="bg-card"
              onClick={() => setNewToken(null)}
            >
              {t("share.hide")}
            </Button>
          </div>
        ) : token ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm" data-testid="share-token-status">
            <dt className="text-muted-foreground">{t("share.created")}</dt>
            <dd>{formatTime(token.createdAt)}</dd>
            <dt className="text-muted-foreground">{t("share.lastUsed")}</dt>
            <dd>{formatTime(token.lastUsedAt)}</dd>
          </dl>
        ) : (
          <p className="text-sm">{t("share.none")}</p>
        )}

        {create.error && !confirm ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(create.error)}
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
              {t("share.replace")}
            </Button>
            <Button
              type="button"
              size="xl"
              variant="ghost"
              className="text-destructive"
              onClick={() => setConfirm("remove")}
            >
              <Trash2Icon data-icon="inline-start" aria-hidden="true" />
              {t("share.remove")}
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
            {t("share.create")}
          </Button>
        )}

        <Link
          href="/household/share-setup"
          className={cn(
            buttonVariants({ variant: "link", size: "touch" }),
            "self-start px-0 text-primary",
          )}
        >
          {t("share.setupLink")}
          <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
        </Link>

        <details className="group rounded-xl border bg-background p-3" open={Boolean(newToken)}>
          <summary className="min-h-11 cursor-pointer content-center font-medium">
            {t("share.showSteps")}
          </summary>
          <ShortcutSetupGuide token={newToken ?? undefined} className="mt-3" />
        </details>
      </div>

      {confirm === "replace" ? (
        <ConfirmDialog
          title={t("share.replaceDialog.title")}
          description={t("share.replaceDialog.description")}
          action={t("share.replace")}
          pending={create.isPending}
          error={errorMessage(create.error)}
          onConfirm={() => createToken(() => setConfirm(null))}
          onClose={() => setConfirm(null)}
        />
      ) : null}
      {confirm === "remove" ? (
        <ConfirmDialog
          title={t("share.removeDialog.title")}
          description={t("share.removeDialog.description")}
          action={t("share.remove")}
          destructive
          pending={remove.isPending}
          error={errorMessage(remove.error)}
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
