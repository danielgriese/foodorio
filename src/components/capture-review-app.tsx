"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangleIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  FolderIcon,
  RotateCwIcon,
  TrashIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  CaptureDraftDetailDocument,
  ConfirmCaptureDocument,
  DeleteCaptureDocument,
  type RecipeContentInput,
  RetryCaptureDocument,
} from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";
import { instagramEmbed, watchOnInstagramOnly } from "@/sources/instagram-embed";

import { PENDING_CAPTURES_QUERY_KEY } from "./capture-drafts-data";
import { useSetCaptureDraftFolders } from "./folders/folder-data";
import { FoldersSheet } from "./folders/folders-sheet";
import { CaptureLinkSearch } from "./capture-link-search";
import { InstagramPlayButton, InstagramPlayer, InstagramWatchLink } from "./instagram-player";
import { StoredVideoPlayer } from "./stored-video-player";
import { useVideoFrameImage } from "./video-frame-image";
import { PasteTextInstead, usePhotoCaptureChoice } from "./capture-review-extras";
import { useLinkOnlyConfirmation } from "./link-only-confirmation";
import { BackLink, PageBody } from "./page-layout";
import { RecipeImage } from "./recipe-image";
import { RecipeContentForm } from "./recipe-content-form";

const POLL_INTERVAL_MS = 1500;

export function CaptureReviewApp({ draftId }: { draftId: number }) {
  const { t } = useTranslation("capture");
  const { errorMessage, message } = useServerMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const queryKey = ["capture-draft", draftId];
  const { data, error, isPending } = useQuery({
    queryKey,
    queryFn: () =>
      graphqlClient.request({
        document: CaptureDraftDetailDocument,
        variables: { id: draftId },
      }),
    refetchInterval: ({ state }) =>
      state.data?.CaptureDraft?.status === "processing" ? POLL_INTERVAL_MS : false,
  });
  const refreshShared = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: PENDING_CAPTURES_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: ["recipe-library"] }),
    ]);
  const photoChoice = usePhotoCaptureChoice(data?.CaptureDraft);
  const confirm = useMutation({
    mutationFn: (variables: { content: RecipeContentInput; addToTryQueue: boolean }) =>
      graphqlClient.request({
        document: ConfirmCaptureDocument,
        variables: {
          draftId,
          ...variables,
          ...photoChoice.confirmVariables(variables.content),
        },
      }),
    onSuccess: async ({ confirmCapture }) => {
      await refreshShared();
      router.push(`/recipes/${confirmCapture.id}`);
    },
  });
  const retry = useMutation({
    mutationFn: () =>
      graphqlClient.request({ document: RetryCaptureDocument, variables: { draftId } }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        refreshShared(),
      ]);
    },
  });
  const remove = useMutation({
    mutationFn: () =>
      graphqlClient.request({ document: DeleteCaptureDocument, variables: { draftId } }),
    onSuccess: async () => {
      await refreshShared();
      router.push("/captures");
    },
  });

  const draft = data?.CaptureDraft;
  // The folders the member chooses here are saved with the draft; the
  // Recipe gets them at confirmation. Foodorio suggests none.
  const folders = draft?.folders ?? [];
  const [foldersOpen, setFoldersOpen] = useState(false);
  const setFolders = useSetCaptureDraftFolders(draftId);
  const [playing, setPlaying] = useState(false);
  // "Use this frame as Recipe image": the frame becomes the draft's image.
  const frameImage = useVideoFrameImage({
    uploadUrl: `/captures/${draftId}/image`,
    onUploaded: async () => {
      setPlaying(false);
      await Promise.all([queryClient.invalidateQueries({ queryKey }), refreshShared()]);
    },
  });
  // The member can watch the post while checking the ingredients.
  const embed = instagramEmbed(draft?.normalizedUrl ?? draft?.sourceUrl);
  // Instagram's embed has no video for this post: link to Instagram instead.
  const watchOnly = watchOnInstagramOnly(draft);
  const busy = confirm.isPending || retry.isPending || remove.isPending;
  const linkOnly = useLinkOnlyConfirmation({
    hasSourceLink: Boolean(draft?.normalizedUrl ?? draft?.sourceUrl),
  });
  const save = (content: RecipeContentInput, addToTryQueue: boolean) =>
    linkOnly.confirmSave(content, () => confirm.mutate({ content, addToTryQueue }));

  return (
    <PageBody className="max-w-3xl gap-6 pt-[max(1rem,env(safe-area-inset-top))] pb-10 lg:mx-0 lg:pt-8">
        {isPending ? (
          <p className="text-sm text-muted-foreground">{t("review.loading")}</p>
        ) : error || !draft ? (
          <div className="flex flex-col gap-3">
            <h1 className="font-heading text-3xl font-semibold">{t("review.unavailableTitle")}</h1>
            <p className="text-sm text-muted-foreground">
              {errorMessage(error) ?? t("review.unavailableText")}
            </p>
            <Link href="/captures" className="text-sm underline underline-offset-4">
              {t("review.allCaptures")}
            </Link>
          </div>
        ) : (
          <>
            <BackLink href="/captures" className="-mb-2">
              {t("review.back")}
            </BackLink>
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <RecipeImage
                  src={draft.image?.sizes?.hero?.url ?? draft.image?.url ?? draft.imageUrl}
                  alt=""
                  seed={draft.id}
                  title={draft.title}
                  sizes="96px"
                  className="size-20 rounded-2xl shadow-card sm:size-24"
                />
                {embed && watchOnly ? (
                  <InstagramWatchLink
                    embed={embed}
                    size="icon"
                    className="absolute inset-0 m-auto"
                  />
                ) : embed && !playing ? (
                  <InstagramPlayButton
                    embed={embed}
                    stored={Boolean(draft.videoUrl)}
                    size="icon"
                    onPlay={() => setPlaying(true)}
                    className="absolute inset-0 m-auto"
                  />
                ) : null}
              </div>
              <div className="flex min-w-0 flex-col gap-1">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {t("review.eyebrow")}
              </p>
              <h1 className="font-heading text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">
                {draft.title || t("review.untitled")}
              </h1>
              {draft.sourceUrl ? (
                <a
                  href={draft.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-sm text-muted-foreground underline underline-offset-4"
                >
                  {draft.linkedUrl
                    ? draft.creatorHandle
                      ? t("review.seenOnCreator", {
                          host: new URL(draft.sourceUrl).hostname.replace(/^www\./, ""),
                          creator: draft.creatorHandle,
                        })
                      : t("review.seenOn", {
                          host: new URL(draft.sourceUrl).hostname.replace(/^www\./, ""),
                        })
                    : new URL(draft.sourceUrl).hostname}
                  <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
                </a>
              ) : null}
              {draft.linkedUrl ? (
                <a
                  href={draft.linkedUrl}
                  target="_blank"
                  rel="noreferrer"
                  data-testid="capture-linked-page"
                  className="flex items-center gap-1 text-sm font-medium text-primary underline underline-offset-4"
                >
                  {t("review.recipeFrom", {
                    host: new URL(draft.linkedUrl).hostname.replace(/^www\./, ""),
                  })}
                  <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
                </a>
              ) : null}
              </div>
            </div>

            {embed && playing && !watchOnly ? (
              draft.videoUrl ? (
                <StoredVideoPlayer
                  src={draft.videoUrl}
                  poster={draft.image?.sizes?.hero?.url ?? draft.image?.url ?? draft.imageUrl}
                  title={draft.title || t("review.playerTitle")}
                  postUrl={embed.postUrl}
                  onClose={() => setPlaying(false)}
                  onFrame={draft.status === "processing" ? undefined : frameImage.onFrame}
                  className="w-full max-w-[420px] self-center sm:self-start"
                />
              ) : (
                <InstagramPlayer
                  embed={embed}
                  title={draft.title || t("review.playerTitle")}
                  onClose={() => setPlaying(false)}
                  className="w-full max-w-[420px] self-center sm:self-start"
                />
              )
            ) : null}

            {draft.status === "processing" ? (
              <div
                className="flex items-center gap-3 rounded-2xl bg-secondary p-6"
                role="status"
                data-testid="capture-processing"
              >
                <Spinner />
                <div className="flex flex-col">
                  <span className="font-medium">{t("review.processingTitle")}</span>
                  <span className="text-sm text-muted-foreground">
                    {t("review.processingHint")}
                  </span>
                </div>
              </div>
            ) : (
              <>
                {draft.status === "failed" ? (
                  <Alert variant="destructive">
                    <AlertTriangleIcon />
                    <AlertTitle>{t("review.failedTitle")}</AlertTitle>
                    <AlertDescription>
                      {t("review.failedText", {
                        error: draft.errorMessage
                          ? message(draft.errorMessage)
                          : t("review.unknownError"),
                      })}
                    </AlertDescription>
                  </Alert>
                ) : null}
                {(draft.warnings ?? []).length > 0 ? (
                  <Alert data-testid="capture-warnings">
                    <AlertTriangleIcon />
                    <AlertTitle>{t("review.warningsTitle")}</AlertTitle>
                    <AlertDescription>
                      <ul className="list-disc pl-4">
                        {(draft.warnings ?? []).map((warning) => (
                          <li key={warning}>{message(warning)}</li>
                        ))}
                      </ul>
                    </AlertDescription>
                  </Alert>
                ) : null}

                {linkOnly.dialog}
                <CaptureLinkSearch key={`search-${draft.attempt}`} draft={draft} />
                <PasteTextInstead key={`paste-${draft.attempt}`} draft={draft} />
                {photoChoice.panel}

                <RecipeContentForm
                  key={`${draft.id}-${draft.attempt}-${draft.status}`}
                  source={draft}
                  afterClassification={
                    <div className="flex flex-col gap-2">
                      <span id="capture-folders-label" className="text-sm font-medium">
                        {t("review.foldersLabel")}
                      </span>
                      <button
                        type="button"
                        aria-labelledby="capture-folders-label capture-folders-value"
                        aria-haspopup="dialog"
                        data-testid="capture-folders"
                        onClick={() => setFoldersOpen(true)}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-lg border border-input px-3 text-left text-base transition-colors hover:bg-secondary/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        <FolderIcon
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                        <span
                          id="capture-folders-value"
                          className={cn(
                            "min-w-0 flex-1 truncate",
                            folders.length === 0 && "text-muted-foreground",
                          )}
                        >
                          {folders.length > 0
                            ? folders.map(({ name }) => name).join(", ")
                            : t("review.foldersNone")}
                        </span>
                        <ChevronRightIcon
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      </button>
                    </div>
                  }
                  actions={(getInput) => (
                    <div className="flex flex-col gap-3 rounded-3xl bg-secondary p-4 sm:p-5">
                      {confirm.error ? (
                        <p className="text-sm text-destructive" role="alert">
                          {errorMessage(confirm.error)}
                        </p>
                      ) : null}
                      {draft.recipe ? (
                        <div className="flex flex-col gap-2">
                          <p className="text-sm text-muted-foreground">
                            {t("review.updateHint", { title: draft.recipe.title })}
                          </p>
                          <Button
                            type="button"
                            size="xl"
                            className="sm:self-start"
                            disabled={busy}
                            onClick={() => save(getInput(), false)}
                          >
                            {confirm.isPending ? <Spinner data-icon="inline-start" /> : null}
                            {t("review.update")}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Button
                            type="button"
                            size="xl"
                            disabled={busy}
                            onClick={() => save(getInput(), true)}
                          >
                            {confirm.isPending ? <Spinner data-icon="inline-start" /> : null}
                            {t("actions.saveToTryQueue", { ns: "recipeForm" })}
                          </Button>
                          <Button
                            type="button"
                            size="xl"
                            variant="outline"
                            disabled={busy}
                            onClick={() => save(getInput(), false)}
                          >
                            {t("actions.saveWithoutQueueing", { ns: "recipeForm" })}
                          </Button>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1">
                        {draft.sourceUrl || draft.kind !== "url" ? (
                          <Button
                            type="button"
                            variant="ghost"
                            className="min-h-11"
                            disabled={busy}
                            onClick={() => retry.mutate()}
                          >
                            <RotateCwIcon data-icon="inline-start" aria-hidden="true" />
                            {t("review.retry")}
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          className="min-h-11"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm(t("review.deleteConfirm"))) {
                              remove.mutate();
                            }
                          }}
                        >
                          <TrashIcon data-icon="inline-start" aria-hidden="true" />
                          {t("review.delete")}
                        </Button>
                        {draft.sourceUrl ? (
                          <a
                            href={draft.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className={cn(buttonVariants({ variant: "ghost" }), "min-h-11")}
                          >
                            {t("review.openOriginal")}
                            <ExternalLinkIcon data-icon="inline-end" aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>
                      {retry.error || remove.error ? (
                        <p className="text-sm text-destructive" role="alert">
                          {errorMessage(retry.error ?? remove.error)}
                        </p>
                      ) : null}
                    </div>
                  )}
                />
              </>
            )}
          </>
        )}
      {frameImage.sheet}
      <FoldersSheet
        open={foldersOpen}
        onOpenChange={(open) => {
          setFoldersOpen(open);
          if (!open) setFolders.reset();
        }}
        selected={folders.map(({ id }) => id)}
        onChange={(folderIds) => setFolders.mutate(folderIds)}
        error={setFolders.error ? errorMessage(setFolders.error) : undefined}
      />
    </PageBody>
  );
}
