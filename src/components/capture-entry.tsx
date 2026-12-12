"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CameraIcon,
  ClipboardPasteIcon,
  LinkIcon,
  PencilLineIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { SubmitTextCaptureDocument } from "@/graphql/generated/graphql";
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";

import { PENDING_CAPTURES_QUERY_KEY } from "./app-header";
import { BookmarkletInstall } from "./bookmarklet-install";
import { CaptureForm } from "./capture-form";

/**
 * Every way to add a Recipe: paste a link, photograph printed pages, paste
 * recipe text, or write it by hand.
 */
type Mode = "link" | "photo" | "text" | "write";

const MODES: { mode: Mode; label: string; icon: typeof LinkIcon }[] = [
  { mode: "link", label: "Link", icon: LinkIcon },
  { mode: "photo", label: "Photo", icon: CameraIcon },
  { mode: "text", label: "Text", icon: ClipboardPasteIcon },
  { mode: "write", label: "Write", icon: PencilLineIcon },
];

const MAX_PHOTOS = 8;
const UPLOAD_EDGE = 2400;

/** Shrinks a phone photo before upload (keeps requests small); falls back to the original. */
async function downscale(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, UPLOAD_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    return blob ?? file;
  } catch {
    return file;
  }
}

function useOpenSubmission() {
  const router = useRouter();
  const queryClient = useQueryClient();

  return async ({ draftId, recipeId }: { draftId?: number | null; recipeId?: number | null }) => {
    await queryClient.invalidateQueries({ queryKey: PENDING_CAPTURES_QUERY_KEY });
    router.push(recipeId ? `/recipes/${recipeId}` : `/captures/${draftId}`);
  };
}

function PhotoCapture() {
  const open = useOpenSubmission();
  const [files, setFiles] = useState<File[]>([]);
  const upload = useMutation({
    mutationFn: async (photos: File[]) => {
      const body = new FormData();
      for (const photo of photos) {
        body.append("photos", await downscale(photo), photo.name.replace(/\.\w+$/, ".jpg"));
      }
      const response = await fetch("/captures/photos", {
        method: "POST",
        body,
        credentials: "include",
      });
      const result = (await response.json()) as { draftId?: number; error?: string };
      if (!response.ok || !result.draftId) {
        throw new Error(result.error ?? "The photos could not be uploaded.");
      }
      return result;
    },
    onSuccess: ({ draftId }) => open({ draftId }),
  });
  const addFiles = (list: FileList | null) =>
    setFiles((current) => [...current, ...Array.from(list ?? [])].slice(0, MAX_PHOTOS));

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        upload.mutate(files);
      }}
    >
      <Field data-invalid={Boolean(upload.error)}>
        <FieldLabel>Photograph a cookbook or magazine page</FieldLabel>
        <FieldDescription>
          Add one photo per page, in page order (up to {MAX_PHOTOS}).
        </FieldDescription>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className={cn(buttonVariants({ variant: "outline", size: "lg" }), "min-h-11 cursor-pointer")}>
            <CameraIcon data-icon="inline-start" aria-hidden="true" />
            Take photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              data-testid="photo-camera-input"
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = "";
              }}
            />
          </label>
          <label className={cn(buttonVariants({ variant: "outline", size: "lg" }), "min-h-11 cursor-pointer")}>
            Choose from gallery
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              data-testid="photo-gallery-input"
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = "";
              }}
            />
          </label>
        </div>
        {files.length > 0 ? (
          <ul className="flex flex-wrap gap-2 text-sm" aria-label="Selected photos">
            {files.map((file, index) => (
              <li key={`${file.name}-${index}`} className="flex items-center gap-1 rounded-md border px-2 py-1">
                <span>
                  {index + 1}. {file.name}
                </span>
                <button
                  type="button"
                  className="text-muted-foreground underline"
                  onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <FieldError>{upload.error?.message}</FieldError>
      </Field>
      <Button
        type="submit"
        size="lg"
        className="min-h-11 sm:self-start"
        disabled={files.length === 0 || upload.isPending}
      >
        {upload.isPending ? <Spinner data-icon="inline-start" /> : null}
        Read {files.length === 1 ? "photo" : `${files.length || ""} photos`.trim()}
      </Button>
    </form>
  );
}

function TextCapture() {
  const open = useOpenSubmission();
  const submit = useMutation({
    mutationFn: (variables: { text: string; url: string | null }) =>
      graphqlClient.request({ document: SubmitTextCaptureDocument, variables }),
    onSuccess: ({ submitTextCapture }) => open(submitTextCapture),
  });

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        submit.mutate({
          text: String(data.get("recipeText") ?? ""),
          url: String(data.get("sourceUrl") ?? "").trim() || null,
        });
      }}
    >
      <Field data-invalid={Boolean(submit.error)}>
        <FieldLabel htmlFor="capture-text">Paste the recipe text</FieldLabel>
        <Textarea
          id="capture-text"
          name="recipeText"
          rows={8}
          required
          placeholder="Ingredients and steps, for example a copied caption or web page"
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="capture-text-url">Source link (optional)</FieldLabel>
        <Input id="capture-text-url" name="sourceUrl" type="url" inputMode="url" placeholder="https://…" />
        <FieldDescription>Where the text comes from, so the Recipe links back to it.</FieldDescription>
        <FieldError>{graphqlErrorMessage(submit.error)}</FieldError>
      </Field>
      <Button type="submit" size="lg" className="min-h-11 sm:self-start" disabled={submit.isPending}>
        {submit.isPending ? <Spinner data-icon="inline-start" /> : null}
        Read recipe
      </Button>
    </form>
  );
}

export function CaptureEntry() {
  const [mode, setMode] = useState<Mode>("link");

  return (
    <section className="flex flex-col gap-4" aria-label="Add a recipe">
      <div className="flex flex-wrap gap-2" role="group" aria-label="How to add a recipe">
        {MODES.map(({ mode: option, label, icon: Icon }) => (
          <Button
            key={option}
            type="button"
            variant={mode === option ? "default" : "outline"}
            className="min-h-11"
            aria-pressed={mode === option}
            onClick={() => setMode(option)}
          >
            <Icon data-icon="inline-start" aria-hidden="true" />
            {label}
          </Button>
        ))}
      </div>
      {mode === "link" ? (
        <>
          <CaptureForm />
          <BookmarkletInstall />
        </>
      ) : null}
      {mode === "photo" ? <PhotoCapture /> : null}
      {mode === "text" ? <TextCapture /> : null}
      {mode === "write" ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            Type a family recipe or one you know by heart.
          </p>
          <Link href="/recipes/new" className={cn(buttonVariants({ size: "lg" }), "min-h-11 sm:self-start")}>
            <PencilLineIcon data-icon="inline-start" aria-hidden="true" />
            Write a recipe
          </Link>
        </div>
      ) : null}
    </section>
  );
}
