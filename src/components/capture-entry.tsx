"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CameraIcon,
  ClipboardPasteIcon,
  ImagesIcon,
  LinkIcon,
  PencilLineIcon,
  XIcon,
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
/**
 * Hosted functions reject request bodies over about 4.5 MB, so one upload
 * stays under this budget: photos shrink further until they fit.
 */
const UPLOAD_BUDGET_BYTES = 4_000_000;
const UPLOAD_STEPS = [
  { edge: 2000, quality: 0.82 },
  { edge: 1600, quality: 0.75 },
  { edge: 1280, quality: 0.7 },
];

/** Shrinks a phone photo before upload (keeps requests small); falls back to the original. */
async function downscale(file: File, edge: number, quality: number): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    return blob ?? file;
  } catch {
    return file;
  }
}

function useOpenSubmission(onCaptured?: () => void) {
  const router = useRouter();
  const queryClient = useQueryClient();

  return async ({ draftId, recipeId }: { draftId?: number | null; recipeId?: number | null }) => {
    await queryClient.invalidateQueries({ queryKey: PENDING_CAPTURES_QUERY_KEY });
    onCaptured?.();
    router.push(recipeId ? `/recipes/${recipeId}` : `/captures/${draftId}`);
  };
}

const TILE =
  "flex min-h-24 flex-1 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed bg-card px-3 py-4 text-sm font-medium transition-colors hover:border-primary/50 hover:bg-accent focus-within:ring-3 focus-within:ring-ring/40";

function PhotoCapture({ onCaptured }: { onCaptured?: () => void }) {
  const open = useOpenSubmission(onCaptured);
  // Each chosen photo keeps a blob URL for its preview; revoked on removal.
  const [files, setFiles] = useState<{ file: File; preview: string }[]>([]);
  const upload = useMutation({
    mutationFn: async (photos: File[]) => {
      let blobs: Blob[] = [];
      for (const { edge, quality } of UPLOAD_STEPS) {
        blobs = await Promise.all(photos.map((photo) => downscale(photo, edge, quality)));
        if (blobs.reduce((sum, blob) => sum + blob.size, 0) <= UPLOAD_BUDGET_BYTES) {
          break;
        }
      }
      if (blobs.reduce((sum, blob) => sum + blob.size, 0) > UPLOAD_BUDGET_BYTES) {
        throw new Error("These photos are too large to send at once. Send fewer pages.");
      }
      const body = new FormData();
      blobs.forEach((blob, index) => {
        body.append("photos", blob, photos[index].name.replace(/\.\w+$/, ".jpg"));
      });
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
  const addFiles = (list: FileList | null) => {
    const room = MAX_PHOTOS - files.length;
    const added = Array.from(list ?? [])
      .slice(0, Math.max(0, room))
      .map((file) => ({ file, preview: URL.createObjectURL(file) }));
    setFiles((current) => [...current, ...added]);
  };
  const removeFile = (index: number) => {
    URL.revokeObjectURL(files[index].preview);
    setFiles((current) => current.filter((_, i) => i !== index));
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        upload.mutate(files.map(({ file }) => file));
      }}
    >
      <Field data-invalid={Boolean(upload.error)}>
        <FieldLabel className="text-[15px]">Photograph a cookbook or magazine page</FieldLabel>
        <FieldDescription>
          Add one photo per page, in page order (up to {MAX_PHOTOS}).
        </FieldDescription>
        <div className="flex gap-2">
          <label className={TILE}>
            <CameraIcon aria-hidden="true" className="size-6 text-primary" />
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
          <label className={TILE}>
            <ImagesIcon aria-hidden="true" className="size-6 text-primary" />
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
            {files.map(({ file, preview }, index) => (
              <li
                key={preview}
                className="relative size-20 overflow-hidden rounded-xl bg-muted shadow-card"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
                <img src={preview} alt="" className="size-full object-cover" />
                <span className="absolute bottom-1 left-1 rounded-full bg-black/60 px-1.5 text-xs font-semibold text-white tabular-nums">
                  {index + 1}
                </span>
                <button
                  type="button"
                  aria-label={`Remove photo ${index + 1} (${file.name})`}
                  className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-black/60 text-white"
                  onClick={() => removeFile(index)}
                >
                  <XIcon aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <FieldError>{upload.error?.message}</FieldError>
      </Field>
      <Button
        type="submit"
        size="xl"
        className="sm:self-start"
        disabled={files.length === 0 || upload.isPending}
      >
        {upload.isPending ? <Spinner data-icon="inline-start" /> : null}
        Read {files.length === 1 ? "photo" : `${files.length || ""} photos`.trim()}
      </Button>
    </form>
  );
}

function TextCapture({ onCaptured }: { onCaptured?: () => void }) {
  const open = useOpenSubmission(onCaptured);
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
        <FieldLabel htmlFor="capture-text" className="text-[15px]">
          Paste the recipe text
        </FieldLabel>
        <Textarea
          id="capture-text"
          name="recipeText"
          rows={7}
          className="rounded-xl bg-background text-base"
          required
          placeholder="Ingredients and steps, for example a copied caption or web page"
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="capture-text-url">Source link (optional)</FieldLabel>
        <Input
          id="capture-text-url"
          name="sourceUrl"
          type="url"
          inputMode="url"
          placeholder="https://…"
          className="h-12 rounded-xl bg-background text-base"
        />
        <FieldDescription>Where the text comes from, so the Recipe links back to it.</FieldDescription>
        <FieldError>{graphqlErrorMessage(submit.error)}</FieldError>
      </Field>
      <Button type="submit" size="xl" className="sm:self-start" disabled={submit.isPending}>
        {submit.isPending ? <Spinner data-icon="inline-start" /> : null}
        Read recipe
      </Button>
    </form>
  );
}

/**
 * `onCaptured` runs after a successful submit (the Capture sheet closes);
 * `autoFocus` focuses the link field when the sheet opens.
 */
export function CaptureEntry({
  onCaptured,
  autoFocus = false,
}: {
  onCaptured?: () => void;
  autoFocus?: boolean;
} = {}) {
  const [mode, setMode] = useState<Mode>("link");

  return (
    <section className="flex flex-col gap-5" aria-label="Add a recipe">
      <div
        className="grid grid-cols-4 gap-1 rounded-2xl bg-muted p-1"
        role="group"
        aria-label="How to add a recipe"
      >
        {MODES.map(({ mode: option, label, icon: Icon }) => (
          <button
            key={option}
            type="button"
            aria-pressed={mode === option}
            onClick={() => setMode(option)}
            className={cn(
              "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold text-muted-foreground transition-colors sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm",
              mode === option
                ? "bg-card text-foreground shadow-card"
                : "hover:text-foreground",
            )}
          >
            <Icon aria-hidden="true" className={cn("size-5 sm:size-4", mode === option && "text-primary")} />
            {label}
          </button>
        ))}
      </div>
      {mode === "link" ? (
        <>
          <CaptureForm onCaptured={onCaptured} autoFocus={autoFocus} />
          <BookmarkletInstall />
        </>
      ) : null}
      {mode === "photo" ? <PhotoCapture onCaptured={onCaptured} /> : null}
      {mode === "text" ? <TextCapture onCaptured={onCaptured} /> : null}
      {mode === "write" ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-secondary p-5">
          <PencilLineIcon aria-hidden="true" className="size-6 text-primary" />
          <p className="text-[15px]">
            Type a family recipe or one you know by heart.
          </p>
          <Link
            href="/recipes/new"
            onClick={() => onCaptured?.()}
            className={cn(buttonVariants({ size: "xl" }), "sm:self-start")}
          >
            Write a recipe
          </Link>
        </div>
      ) : null}
    </section>
  );
}
