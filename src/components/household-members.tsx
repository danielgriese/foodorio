"use client";

import {
  CheckIcon,
  CopyIcon,
  EllipsisIcon,
  LinkIcon,
  LockIcon,
  ShareIcon,
  UserMinusIcon,
  UserPlusIcon,
} from "lucide-react";
import { useRef, useState } from "react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { formatDate, useUiLanguage } from "@/i18n/format";
import { useServerMessage } from "@/i18n/use-server-message";
import { copyText } from "@/lib/copy-text";

import {
  useAddHouseholdMember,
  useRegenerateMemberAccessLink,
  useRemoveHouseholdMember,
} from "./app-data";
import { MemberAvatar } from "./app-shell";

/** Keep in step with the server: src/household/household-members.ts. */
const MAX_HOUSEHOLD_MEMBERS = 6;
const MAX_MEMBER_NAME_LENGTH = 40;

type Member = { id: number; displayName: string; createdAt?: unknown };

type AccessLink = { displayName: string; url: string; isOwn: boolean };

/** What the member is doing: one overlay at a time. */
type Task =
  | { kind: "add" }
  | { kind: "link"; link: AccessLink }
  | { kind: "regenerate"; member: Member }
  | { kind: "remove"; member: Member };

function accessUrl(accessPath: string): string {
  return new URL(accessPath, window.location.origin).toString();
}

function AddMemberForm({ onAdded }: { onAdded: (link: AccessLink) => void }) {
  const { t } = useTranslation("household");
  const { errorMessage } = useServerMessage();
  const add = useAddHouseholdMember();
  const error = errorMessage(add.error);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get("displayName") ?? "");
        add.mutate(name, {
          onSuccess: ({ accessPath, displayName }) =>
            onAdded({ displayName, url: accessUrl(accessPath), isOwn: false }),
        });
      }}
    >
      <Field data-invalid={Boolean(error) || undefined}>
        <FieldLabel htmlFor="member-name">{t("members.add.nameLabel")}</FieldLabel>
        <Input
          id="member-name"
          name="displayName"
          autoFocus
          autoComplete="off"
          required
          maxLength={MAX_MEMBER_NAME_LENGTH}
          placeholder={t("members.add.namePlaceholder")}
          aria-invalid={Boolean(error)}
          className="h-12 rounded-xl bg-background px-3.5 text-base"
        />
        <FieldDescription>{t("members.add.nameHint")}</FieldDescription>
        <FieldError>{error}</FieldError>
      </Field>
      <Button type="submit" size="xl" disabled={add.isPending}>
        {add.isPending ? <Spinner data-icon="inline-start" /> : null}
        {t("members.addMember")}
      </Button>
    </form>
  );
}

function AccessLinkPanel({ link, onDone }: { link: AccessLink; onDone: () => void }) {
  const { t } = useTranslation("household");
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const canShare = typeof navigator.share === "function";
  const name = link.displayName;

  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor="access-link">{t("members.link.label")}</FieldLabel>
        <Input
          id="access-link"
          ref={inputRef}
          readOnly
          value={link.url}
          onFocus={(event) => event.currentTarget.select()}
          className="h-12 rounded-xl bg-background px-3.5 font-mono text-sm"
        />
        {copyFailed ? (
          <FieldDescription role="status">{t("members.link.copyFailed")}</FieldDescription>
        ) : null}
      </Field>
      <div className="flex gap-2">
        <Button
          type="button"
          size="xl"
          className="flex-1"
          onClick={async () => {
            if (await copyText(link.url, inputRef.current)) {
              setCopyFailed(false);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } else {
              setCopyFailed(true);
            }
          }}
        >
          {copied ? (
            <CheckIcon data-icon="inline-start" aria-hidden="true" />
          ) : (
            <CopyIcon data-icon="inline-start" aria-hidden="true" />
          )}
          <span aria-live="polite">
            {copied ? t("actions.copied", { ns: "common" }) : t("members.link.copy")}
          </span>
        </Button>
        {canShare ? (
          <Button
            type="button"
            size="xl"
            variant="secondary"
            className="flex-1"
            onClick={() => {
              // The member may close the share sheet; that is not an error.
              navigator
                .share({
                  title: "Foodorio",
                  text: t("members.link.shareText", { name }),
                  url: link.url,
                })
                .catch(() => undefined);
            }}
          >
            <ShareIcon data-icon="inline-start" aria-hidden="true" />
            {t("members.link.share")}
          </Button>
        ) : null}
      </div>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
        <li>
          {link.isOwn ? t("members.link.signsInOwn") : t("members.link.signsInOther", { name })}
        </li>
        <li>
          {link.isOwn ? t("members.link.sendOnlyOwn") : t("members.link.sendOnlyOther", { name })}
        </li>
        <li>{t("members.link.shownOnce")}</li>
      </ul>
      <Button type="button" size="xl" variant="outline" onClick={onDone}>
        {t("actions.done", { ns: "common" })}
      </Button>
    </div>
  );
}

function RegenerateLinkDialog({
  member,
  isOwn,
  onClose,
  onRegenerated,
}: {
  member: Member;
  isOwn: boolean;
  onClose: () => void;
  onRegenerated: (link: AccessLink) => void;
}) {
  const { t } = useTranslation("household");
  const { errorMessage } = useServerMessage();
  const regenerate = useRegenerateMemberAccessLink();
  const error = errorMessage(regenerate.error);
  const name = member.displayName;

  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isOwn
              ? t("members.regenerate.titleOwn")
              : t("members.regenerate.titleOther", { name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isOwn
              ? t("members.regenerate.descriptionOwn")
              : t("members.regenerate.descriptionOther", { name })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel size="touch">
            {t("actions.cancel", { ns: "common" })}
          </AlertDialogCancel>
          <AlertDialogAction
            size="touch"
            disabled={regenerate.isPending}
            onClick={() =>
              regenerate.mutate(member.id, {
                onSuccess: ({ accessPath, displayName }) =>
                  onRegenerated({ displayName, url: accessUrl(accessPath), isOwn }),
              })
            }
          >
            {regenerate.isPending ? <Spinner data-icon="inline-start" /> : null}
            {t("members.regenerate.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RemoveMemberDialog({
  member,
  onClose,
}: {
  member: Member;
  onClose: () => void;
}) {
  const { t } = useTranslation("household");
  const { errorMessage } = useServerMessage();
  const remove = useRemoveHouseholdMember();
  const error = errorMessage(remove.error);
  const name = member.displayName;

  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("members.remove.title", { name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("members.remove.description", { name })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel size="touch">
            {t("actions.cancel", { ns: "common" })}
          </AlertDialogCancel>
          <AlertDialogAction
            size="touch"
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate(member.id, { onSuccess: onClose })}
          >
            {remove.isPending ? <Spinner data-icon="inline-start" /> : null}
            {t("members.remove.confirm", { name })}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * The Members section of the Household screen. Every member may add a member,
 * create a new access link for any member, and remove another member.
 */
export function HouseholdMembers({
  members,
  currentMembershipId,
}: {
  members: Member[];
  currentMembershipId: number | undefined;
}) {
  const { t } = useTranslation("household");
  const language = useUiLanguage();
  const [task, setTask] = useState<Task | null>(null);
  const close = () => setTask(null);
  const isFull = members.length >= MAX_HOUSEHOLD_MEMBERS;
  const sheetTask = task?.kind === "add" || task?.kind === "link" ? task : null;
  // The sheet keeps its last content while it closes.
  const [sheetContent, setSheetContent] = useState(sheetTask);
  if (sheetTask && sheetTask !== sheetContent) {
    setSheetContent(sheetTask);
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="members-title">
      <h2 id="members-title" className="font-heading text-xl font-semibold">
        {t("members.title")}
      </h2>
      <ul className="flex flex-col overflow-hidden rounded-2xl bg-card shadow-card">
        {members.map((member) => {
          const isCurrent = member.id === currentMembershipId;

          return (
            <li
              key={member.id}
              className="flex items-center gap-3 border-b py-2.5 pr-2 pl-4 last:border-b-0"
            >
              <MemberAvatar name={member.displayName} className="size-11 text-lg" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-2">
                  <span className="truncate font-semibold">{member.displayName}</span>
                  {isCurrent ? <Badge variant="secondary">{t("members.you")}</Badge> : null}
                </span>
                <span className="text-sm text-muted-foreground">
                  {t("members.memberSince", {
                    date: formatDate(String(member.createdAt), language, {
                      month: "long",
                      year: "numeric",
                    }),
                  })}
                </span>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-touch"
                      className="text-muted-foreground"
                      aria-label={t("members.manage", { name: member.displayName })}
                    />
                  }
                >
                  <EllipsisIcon aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-auto min-w-56">
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      className="min-h-11 gap-2.5 px-3 text-base whitespace-nowrap"
                      onClick={() => setTask({ kind: "regenerate", member })}
                    >
                      <LinkIcon aria-hidden="true" />
                      {t("members.newAccessLink")}
                    </DropdownMenuItem>
                    {isCurrent ? null : (
                      <DropdownMenuItem
                        variant="destructive"
                        className="min-h-11 gap-2.5 px-3 text-base whitespace-nowrap"
                        onClick={() => setTask({ kind: "remove", member })}
                      >
                        <UserMinusIcon aria-hidden="true" />
                        {t("members.removeFromHousehold")}
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          );
        })}
      </ul>
      <Button
        type="button"
        variant="secondary"
        size="xl"
        className="self-start"
        disabled={isFull}
        onClick={() => setTask({ kind: "add" })}
      >
        <UserPlusIcon data-icon="inline-start" aria-hidden="true" />
        {t("members.addMember")}
      </Button>
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <LockIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          {t("members.equalSay")}
          {isFull ? ` ${t("members.maxMembers", { max: MAX_HOUSEHOLD_MEMBERS })}` : null}
        </span>
      </p>

      <Sheet open={sheetTask !== null} onOpenChange={(open) => !open && close()}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[92dvh] w-full max-w-xl gap-0 overflow-y-auto rounded-t-3xl border-0 bg-background outline-none pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:bottom-6 sm:rounded-3xl"
        >
          <div aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-border" />
          {sheetContent?.kind === "link" ? (
            <>
              <SheetHeader className="px-5 pt-4 pb-2">
                <SheetTitle className="text-2xl font-semibold">
                  {sheetContent.link.isOwn
                    ? t("members.link.titleOwn")
                    : t("members.link.titleOther", { name: sheetContent.link.displayName })}
                </SheetTitle>
                <SheetDescription>
                  {sheetContent.link.isOwn
                    ? t("members.link.descriptionOwn")
                    : t("members.link.descriptionOther", {
                        name: sheetContent.link.displayName,
                      })}
                </SheetDescription>
              </SheetHeader>
              <div className="px-5 pt-3 pb-2">
                <AccessLinkPanel link={sheetContent.link} onDone={close} />
              </div>
            </>
          ) : (
            <>
              <SheetHeader className="px-5 pt-4 pb-2">
                <SheetTitle className="text-2xl font-semibold">
                  {t("members.add.title")}
                </SheetTitle>
                <SheetDescription>{t("members.add.description")}</SheetDescription>
              </SheetHeader>
              <div className="px-5 pt-3 pb-2">
                <AddMemberForm onAdded={(link) => setTask({ kind: "link", link })} />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {task?.kind === "regenerate" ? (
        <RegenerateLinkDialog
          member={task.member}
          isOwn={task.member.id === currentMembershipId}
          onClose={close}
          onRegenerated={(link) => setTask({ kind: "link", link })}
        />
      ) : null}
      {task?.kind === "remove" ? (
        <RemoveMemberDialog member={task.member} onClose={close} />
      ) : null}
    </section>
  );
}
