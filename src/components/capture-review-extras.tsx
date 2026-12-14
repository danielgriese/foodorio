"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardPasteIcon, CropIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  type CaptureDraftDetailQuery,
  ProvidePastedTextDocument,
  type RecipeContentInput,
} from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";
import { PhotoError, uploadPhoto } from "@/lib/photo-upload";
import { cn } from "@/lib/utils";
import { hasRecipeContent } from "@/recipes/recipe-savability";

import { PENDING_CAPTURES_QUERY_KEY } from "./capture-drafts-data";
import { BookmarkletInstall } from "./bookmarklet-install";
import { PhotoCropSheet, usePhotoErrorMessage } from "./photo-crop-sheet";
import { RecipeImage } from "./recipe-image";
import { TakeOrChoosePhoto } from "./take-or-choose-photo";

/**
 * Capture review additions for non-link Captures: the "paste the recipe
 * text instead" fallback for links that could not be read, and the photo
 * panel (pages, dish photo, Recipe image choice and crop, book or magazine
 * attribution).
 */
type Draft = NonNullable<CaptureDraftDetailQuery["CaptureDraft"]>;

/** Offered when a link Capture failed or came back without ingredients and steps. */
export function PasteTextInstead({ draft }: { draft: Draft }) {
  const { t } = useTranslation("capture");
  const { errorMessage } = useServerMessage();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(draft.status === "failed");
  const provide = useMutation({
    mutationFn: (text: string) =>
      graphqlClient.request({
        document: ProvidePastedTextDocument,
        variables: { draftId: draft.id, text },
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["capture-draft", draft.id] }),
        queryClient.invalidateQueries({ queryKey: PENDING_CAPTURES_QUERY_KEY }),
      ]),
  });
  const offered =
    draft.kind !== "photo" &&
    Boolean(draft.sourceUrl) &&
    (draft.status === "failed" || !hasRecipeContent(draft));

  if (!offered) {
    return null;
  }

  const fallbacks =
    draft.status === "failed" ? (
      <div className="flex flex-col gap-3 rounded-2xl bg-secondary p-4 text-sm sm:p-5" data-testid="capture-fallbacks">
        <p className="font-heading text-lg font-semibold">{t("fallbacks.title")}</p>
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-secondary-foreground">
          <li>{t("fallbacks.bookmarklet")}</li>
          <li>{t("fallbacks.paste")}</li>
          <li>{t("fallbacks.photo")}</li>
        </ol>
        <BookmarkletInstall className="bg-card" />
      </div>
    ) : null;

  if (!open) {
    return (
      <>
        {fallbacks}
        <Button type="button" variant="outline" size="xl" className="self-start bg-card" onClick={() => setOpen(true)}>
          <ClipboardPasteIcon data-icon="inline-start" aria-hidden="true" />
          {t("pasteInstead.label")}
        </Button>
      </>
    );
  }

  return (
    <>
    {fallbacks}
    <form
      className="flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-card sm:p-5"
      data-testid="paste-text-instead"
      onSubmit={(event) => {
        event.preventDefault();
        provide.mutate(String(new FormData(event.currentTarget).get("recipeText") ?? ""));
      }}
    >
      <Field data-invalid={Boolean(provide.error)}>
        <FieldLabel htmlFor="paste-instead-text" className="text-[15px]">
          {t("pasteInstead.label")}
        </FieldLabel>
        <FieldDescription>{t("pasteInstead.hint")}</FieldDescription>
        <Textarea
          id="paste-instead-text"
          name="recipeText"
          rows={8}
          required
          className="rounded-xl bg-background text-base"
        />
        <FieldError>{errorMessage(provide.error)}</FieldError>
      </Field>
      <Button type="submit" size="xl" className="self-start" disabled={provide.isPending}>
        {provide.isPending ? <Spinner data-icon="inline-start" /> : null}
        {t("pasteInstead.submit")}
      </Button>
    </form>
    </>
  );
}

type PhotoChoice = {
  id: number;
  label: string;
  /** "Crop dish photo" or "Crop page 2": the button and the crop sheet title. */
  cropLabel: string;
  src: string | null | undefined;
  full: string | null | undefined;
};

/** Full-size Media as a blob URL, so the crop canvas never reads another origin. */
async function blobUrlOf(src: string): Promise<string> {
  const response = await fetch(src, { credentials: "include" });
  if (!response.ok) {
    throw new PhotoError("photoError.cropLoadFailed");
  }
  return URL.createObjectURL(await response.blob());
}

/**
 * Photo Captures: shows the pages and the dish photo, collects the Recipe
 * image choice (preselected: the member's dish photo, else the page photo
 * the model recognized as a dish picture), offers "Add a dish photo" and
 * "Crop", and collects the book or magazine attribution.
 * `confirmVariables` adds them to the confirm mutation.
 */
export function usePhotoCaptureChoice(draft: Draft | null | undefined) {
  const { t } = useTranslation("capture");
  const photoErrorMessage = usePhotoErrorMessage();
  const queryClient = useQueryClient();
  // Payload's GraphQL may resolve hasMany uploads out of order; photos are
  // stored in page order, so their ids ascend.
  const photos =
    draft?.kind === "photo" ? [...(draft.photos ?? [])].sort((a, b) => a.id - b.id) : [];
  const [heroPhotoId, setHeroPhotoId] = useState<number | null | undefined>(undefined);
  const [publication, setPublication] = useState<string | undefined>(undefined);
  const [page, setPage] = useState<string | undefined>(undefined);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const loadCrop = useMutation({ mutationFn: blobUrlOf, onSuccess: setCropSrc });
  const hero = heroPhotoId === undefined ? (draft?.image?.id ?? null) : heroPhotoId;
  const publicationTitle = publication ?? draft?.publisher ?? "";
  const pageText = page ?? draft?.sourcePage ?? "";
  // The draft image is a page photo, or the dish photo (or a crop) when it
  // is not one of the pages.
  const dishImage =
    draft?.image && !photos.some((photo) => photo.id === draft.image?.id) ? draft.image : null;
  const choices: PhotoChoice[] = [
    ...(dishImage
      ? [
          {
            id: dishImage.id,
            label: t("photos.dishPhoto"),
            cropLabel: t("photos.cropDish"),
            src: dishImage.sizes?.hero?.url ?? dishImage.url,
            full: dishImage.url,
          },
        ]
      : []),
    ...photos.map((photo, index) => ({
      id: photo.id,
      label: t("photos.page", { number: index + 1 }),
      cropLabel: t("photos.cropPage", { number: index + 1 }),
      src: photo.sizes?.hero?.url ?? photo.url,
      full: photo.url,
    })),
  ];
  const selected = choices.find((choice) => choice.id === hero) ?? null;

  async function selectUploaded(mediaId: number) {
    setHeroPhotoId(mediaId);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["capture-draft", draft?.id] }),
      queryClient.invalidateQueries({ queryKey: PENDING_CAPTURES_QUERY_KEY }),
    ]);
  }

  function confirmVariables(content: RecipeContentInput): {
    content: RecipeContentInput;
    heroPhotoId?: number | null;
    sourcePage?: string | null;
  } {
    if (photos.length === 0) {
      return { content };
    }

    return {
      content: {
        ...content,
        imageUrl: null,
        publisher: publicationTitle.trim() || content.publisher || null,
      },
      heroPhotoId: hero,
      sourcePage: pageText.trim() || null,
    };
  }

  const uploadUrl = `/captures/${draft?.id}/image`;
  const panel =
    photos.length === 0 ? null : (
      <section
        className="flex flex-col gap-4 rounded-2xl bg-card p-4 shadow-card sm:p-5"
        data-testid="photo-capture-panel"
      >
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-semibold">{t("photos.title")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("photos.hint")}
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {choices.map((choice) => {
            const isSelected = hero === choice.id;

            return (
              <li key={choice.id} className="flex flex-col gap-1">
                <button
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={t("photos.useAsImage", { label: choice.label })}
                  onClick={() => setHeroPhotoId(choice.id)}
                  className={cn(
                    "relative overflow-hidden rounded-xl ring-offset-2 ring-offset-card transition-shadow",
                    isSelected ? "ring-3 ring-primary" : "ring-1 ring-border",
                  )}
                >
                  {choice.src ? (
                    <RecipeImage src={choice.src} alt={choice.label} sizes="320px" className="aspect-[3/4] w-full" />
                  ) : null}
                  {isSelected ? (
                    <span className="absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                      {t("photos.recipeImage")}
                    </span>
                  ) : null}
                </button>
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{choice.label}</span>
                  {choice.full ? (
                    <a href={choice.full} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                      {t("photos.fullSize")}
                    </a>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap gap-2">
          <TakeOrChoosePhoto
            label={t("photos.addDish")}
            uploadUrl={uploadUrl}
            cropTitle={t("photos.cropDishTitle")}
            testId="review-dish-photo-input"
            onUploaded={selectUploaded}
          />
          {selected?.full ? (
            <Button
              type="button"
              variant="outline"
              size="touch"
              className="bg-card"
              disabled={loadCrop.isPending}
              onClick={() => loadCrop.mutate(selected.full!)}
            >
              {loadCrop.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <CropIcon data-icon="inline-start" aria-hidden="true" />
              )}
              {selected.cropLabel}
            </Button>
          ) : null}
          <Button
            type="button"
            variant={hero === null ? "default" : "outline"}
            aria-pressed={hero === null}
            size="touch"
            onClick={() => setHeroPhotoId(null)}
          >
            {t("photos.noImage")}
          </Button>
        </div>
        {loadCrop.error ? (
          <p className="text-sm text-destructive" role="alert">
            {photoErrorMessage(loadCrop.error)}
          </p>
        ) : null}
        <PhotoCropSheet
          key={cropSrc ?? "none"}
          src={cropSrc}
          title={selected?.cropLabel ?? t("photos.cropPhoto")}
          onCancel={() => {
            if (cropSrc) URL.revokeObjectURL(cropSrc);
            setCropSrc(null);
          }}
          onDone={async (photo) => {
            await selectUploaded(await uploadPhoto(uploadUrl, photo, "dish-crop"));
            if (cropSrc) URL.revokeObjectURL(cropSrc);
            setCropSrc(null);
          }}
        />
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <Field>
            <FieldLabel htmlFor="photo-publication">{t("photos.publication")}</FieldLabel>
            <Input
              id="photo-publication"
              value={publicationTitle}
              placeholder={t("photos.publicationPlaceholder")}
              className="h-11 rounded-xl bg-background text-base"
              onChange={(event) => setPublication(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="photo-page">{t("photos.pageNumber")}</FieldLabel>
            <Input
              id="photo-page"
              value={pageText}
              inputMode="numeric"
              className="h-11 rounded-xl bg-background text-base"
              onChange={(event) => setPage(event.target.value)}
            />
          </Field>
        </div>
      </section>
    );

  return { panel, confirmVariables };
}
