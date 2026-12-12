"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardPasteIcon } from "lucide-react";
import { useState } from "react";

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
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";
import { hasRecipeContent } from "@/recipes/recipe-savability";

import { PENDING_CAPTURES_QUERY_KEY } from "./app-header";
import { BookmarkletInstall } from "./bookmarklet-install";
import { RecipeImage } from "./recipe-image";

/**
 * Capture review additions for non-link Captures: the "paste the recipe
 * text instead" fallback for links that could not be read, and the photo
 * panel (pages, Recipe image choice, book or magazine attribution).
 */
type Draft = NonNullable<CaptureDraftDetailQuery["CaptureDraft"]>;

/** Offered when a link Capture failed or came back without ingredients and steps. */
export function PasteTextInstead({ draft }: { draft: Draft }) {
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
        <p className="font-heading text-lg font-semibold">Three other ways to capture this recipe</p>
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-secondary-foreground">
          <li>
            Open the recipe page in your browser and run the &quot;Save to Foodorio&quot;
            bookmarklet there (it also works when you are signed in, e.g. Cookidoo).
          </li>
          <li>Paste the recipe text below.</li>
          <li>Take a photo or screenshot of the recipe and use Photo under Captures.</li>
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
          Paste the recipe text instead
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
          Paste the recipe text instead
        </FieldLabel>
        <FieldDescription>
          Copy the ingredients and steps from the original (caption or page) and paste them
          here. The Recipe keeps its link.
        </FieldDescription>
        <Textarea
          id="paste-instead-text"
          name="recipeText"
          rows={8}
          required
          className="rounded-xl bg-background text-base"
        />
        <FieldError>{graphqlErrorMessage(provide.error)}</FieldError>
      </Field>
      <Button type="submit" size="xl" className="self-start" disabled={provide.isPending}>
        {provide.isPending ? <Spinner data-icon="inline-start" /> : null}
        Read pasted text
      </Button>
    </form>
    </>
  );
}

/**
 * Photo Captures: shows the pages and collects the Recipe image choice and
 * the book or magazine attribution. `confirmVariables` adds them to the
 * confirm mutation.
 */
export function usePhotoCaptureChoice(draft: Draft | null | undefined) {
  // Payload's GraphQL may resolve hasMany uploads out of order; photos are
  // stored in page order, so their ids ascend.
  const photos =
    draft?.kind === "photo" ? [...(draft.photos ?? [])].sort((a, b) => a.id - b.id) : [];
  const [heroPhotoId, setHeroPhotoId] = useState<number | null | undefined>(undefined);
  const [publication, setPublication] = useState<string | undefined>(undefined);
  const [page, setPage] = useState<string | undefined>(undefined);
  // A photo of a printed page makes a poor library card, so photo Captures
  // start without a Recipe image; the member can pick a page photo.
  const hero = heroPhotoId === undefined ? (draft?.image?.id ?? null) : heroPhotoId;
  const publicationTitle = publication ?? draft?.publisher ?? "";
  const pageText = page ?? draft?.sourcePage ?? "";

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

  const panel =
    photos.length === 0 ? null : (
      <section
        className="flex flex-col gap-4 rounded-2xl bg-card p-4 shadow-card sm:p-5"
        data-testid="photo-capture-panel"
      >
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-semibold">Photographed pages</h2>
          <p className="text-sm text-muted-foreground">
            Compare the fields below with the photos. Page photos rarely make a good
            library picture, so the Recipe has no image unless you tap a photo.
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo, index) => {
            const src = photo.sizes?.hero?.url ?? photo.url;
            const selected = hero === photo.id;

            return (
              <li key={photo.id} className="flex flex-col gap-1">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setHeroPhotoId(photo.id)}
                  className={cn(
                    "relative overflow-hidden rounded-xl ring-offset-2 ring-offset-card transition-shadow",
                    selected ? "ring-3 ring-primary" : "ring-1 ring-border",
                  )}
                >
                  {src ? (
                    <RecipeImage src={src} alt={`Page ${index + 1}`} sizes="320px" className="aspect-[3/4] w-full" />
                  ) : null}
                  {selected ? (
                    <span className="absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                      Recipe image
                    </span>
                  ) : null}
                </button>
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>Page {index + 1}</span>
                  {src ? (
                    <a href={photo.url ?? src} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                      Full size
                    </a>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        <Button
          type="button"
          variant={hero === null ? "default" : "outline"}
          aria-pressed={hero === null}
          size="touch"
          className="self-start"
          onClick={() => setHeroPhotoId(null)}
        >
          No Recipe image
        </Button>
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <Field>
            <FieldLabel htmlFor="photo-publication">Book or magazine</FieldLabel>
            <Input
              id="photo-publication"
              value={publicationTitle}
              placeholder="e.g. Ottolenghi Simple"
              className="h-11 rounded-xl bg-background text-base"
              onChange={(event) => setPublication(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="photo-page">Page (optional)</FieldLabel>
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
