"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownIcon,
  ArrowUpIcon,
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
import { useTranslation } from "react-i18next";

import { extractLinkFromText } from "@/capture/shared-url";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { SubmitTextCaptureDocument } from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";
import { jpegName, shrinkForUpload } from "@/lib/photo-upload";
import { cn } from "@/lib/utils";

import { PENDING_CAPTURES_QUERY_KEY } from "./capture-drafts-data";
import { BookmarkletInstall } from "./bookmarklet-install";
import { CaptureForm } from "./capture-form";
import { pasteLinkOnly } from "./link-input";
import { usePhotoErrorMessage } from "./photo-crop-sheet";

/**
 * Every way to add a Recipe: paste a link, photograph printed pages, paste
 * recipe text, or write it by hand.
 */
type Mode = "link" | "photo" | "text" | "write";

const MODES = [
  { mode: "link", label: "entry.modes.link", icon: LinkIcon },
  { mode: "photo", label: "entry.modes.photo", icon: CameraIcon },
  { mode: "text", label: "entry.modes.text", icon: ClipboardPasteIcon },
  { mode: "write", label: "entry.modes.write", icon: PencilLineIcon },
] as const satisfies readonly { mode: Mode; label: string; icon: typeof LinkIcon }[];

const MAX_PHOTOS = 8;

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
  "flex min-h-20 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed bg-card px-3 py-4 text-sm font-medium transition-colors hover:border-primary/50 hover:bg-accent focus-within:ring-3 focus-within:ring-ring/40";

type ChosenPhoto = { file: File; preview: string };

function PhotoThumb({ preview }: { preview: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- local blob preview
    <img src={preview} alt="" className="size-16 shrink-0 rounded-xl bg-muted object-cover shadow-card" />
  );
}

/**
 * Photo Capture: the recipe pages (read in page order) and an optional dish
 * photo (the picture in the book, or the cooked dish) that becomes the
 * Recipe image and is not read as a page. The file inputs have no `capture`
 * attribute, so iPhone offers the camera and the photo library.
 */
function PhotoCapture({ onCaptured }: { onCaptured?: () => void }) {
  const { t } = useTranslation("capture");
  const photoErrorMessage = usePhotoErrorMessage();
  const open = useOpenSubmission(onCaptured);
  // Each chosen photo keeps a blob URL for its preview; revoked on removal.
  const [pages, setPages] = useState<ChosenPhoto[]>([]);
  const [dish, setDish] = useState<ChosenPhoto | null>(null);
  const upload = useMutation({
    mutationFn: async ({ pages, dish }: { pages: File[]; dish: File | null }) => {
      // Pages and dish photo share one request, so they shrink together.
      const blobs = await shrinkForUpload(dish ? [...pages, dish] : pages);
      const body = new FormData();
      pages.forEach((page, index) => {
        body.append("photos", blobs[index], jpegName(page.name, `page-${index + 1}`));
      });
      if (dish) {
        body.append("dishPhoto", blobs[pages.length], jpegName(dish.name, "dish"));
      }
      const response = await fetch("/captures/photos", {
        method: "POST",
        body,
        credentials: "include",
      });
      const result = (await response.json().catch(() => ({}))) as {
        draftId?: number;
        error?: string;
      };
      if (!response.ok || !result.draftId) {
        // A text from the upload route is a server message, translated at display.
        throw new Error(result.error ?? t("entry.photo.uploadFailed"));
      }
      return result;
    },
    onSuccess: ({ draftId }) => open({ draftId }),
  });
  const addPages = (list: FileList | null) => {
    const room = MAX_PHOTOS - pages.length;
    const added = Array.from(list ?? [])
      .slice(0, Math.max(0, room))
      .map((file) => ({ file, preview: URL.createObjectURL(file) }));
    setPages((current) => [...current, ...added]);
  };
  const removePage = (index: number) => {
    URL.revokeObjectURL(pages[index].preview);
    setPages((current) => current.filter((_, i) => i !== index));
  };
  const movePage = (index: number, by: -1 | 1) => {
    setPages((current) => {
      const next = [...current];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });
  };
  const chooseDish = (file: File | undefined) => {
    if (dish) URL.revokeObjectURL(dish.preview);
    setDish(file ? { file, preview: URL.createObjectURL(file) } : null);
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        upload.mutate({ pages: pages.map(({ file }) => file), dish: dish?.file ?? null });
      }}
    >
      <Field>
        <FieldLabel className="text-[15px]">{t("entry.photo.pagesLabel")}</FieldLabel>
        <FieldDescription>{t("entry.photo.pagesHint", { max: MAX_PHOTOS })}</FieldDescription>
        {pages.length > 0 ? (
          <ol className="flex flex-col gap-2" aria-label={t("entry.photo.pagesLabel")}>
            {pages.map(({ file, preview }, index) => (
              <li
                key={preview}
                className="flex items-center gap-3 rounded-2xl bg-card p-2 shadow-card"
              >
                <PhotoThumb preview={preview} />
                <span className="flex-1 text-sm font-medium">{t("entry.photo.page", { number: index + 1 })}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-touch"
                  aria-label={t("entry.photo.movePageUp", { number: index + 1 })}
                  disabled={index === 0}
                  onClick={() => movePage(index, -1)}
                >
                  <ArrowUpIcon aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-touch"
                  aria-label={t("entry.photo.movePageDown", { number: index + 1 })}
                  disabled={index === pages.length - 1}
                  onClick={() => movePage(index, 1)}
                >
                  <ArrowDownIcon aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-touch"
                  aria-label={t("entry.photo.removePage", { number: index + 1, name: file.name })}
                  onClick={() => removePage(index)}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ol>
        ) : null}
        {pages.length < MAX_PHOTOS ? (
          <label className={TILE}>
            <ImagesIcon aria-hidden="true" className="size-6 text-primary" />
            {pages.length === 0 ? t("entry.photo.addPages") : t("entry.photo.addMorePages")}
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              data-testid="photo-pages-input"
              onChange={(event) => {
                addPages(event.target.files);
                event.target.value = "";
              }}
            />
          </label>
        ) : null}
      </Field>

      <Field>
        <FieldLabel className="text-[15px]">{t("entry.photo.dishLabel")}</FieldLabel>
        <FieldDescription>{t("entry.photo.dishHint")}</FieldDescription>
        {dish ? (
          <div className="flex items-center gap-3 rounded-2xl bg-card p-2 shadow-card">
            <PhotoThumb preview={dish.preview} />
            <span className="flex-1 text-sm font-medium">{t("entry.photo.dishPhoto")}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-touch"
              aria-label={t("entry.photo.removeDish", { name: dish.file.name })}
              onClick={() => chooseDish(undefined)}
            >
              <XIcon aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <label className={TILE}>
            <CameraIcon aria-hidden="true" className="size-6 text-primary" />
            {t("entry.photo.addDish")}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              data-testid="photo-dish-input"
              onChange={(event) => {
                chooseDish(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        )}
      </Field>

      <Field data-invalid={Boolean(upload.error)}>
        <FieldError>{upload.error ? photoErrorMessage(upload.error) : null}</FieldError>
        <Button
          type="submit"
          size="xl"
          className="sm:self-start"
          disabled={pages.length === 0 || upload.isPending}
        >
          {upload.isPending ? <Spinner data-icon="inline-start" /> : null}
          {pages.length === 0
            ? t("entry.photo.readNone")
            : t("entry.photo.read", { count: pages.length })}
        </Button>
      </Field>
    </form>
  );
}

function TextCapture({ onCaptured }: { onCaptured?: () => void }) {
  const { t } = useTranslation("capture");
  const { errorMessage } = useServerMessage();
  const open = useOpenSubmission(onCaptured);
  const submit = useMutation({
    mutationFn: (variables: { text: string; url: string | null }) =>
      graphqlClient.request({ document: SubmitTextCaptureDocument, variables }),
    onSuccess: ({ submitTextCapture }) => open(submitTextCapture),
  });
  const [noLink, setNoLink] = useState(false);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const entered = String(data.get("sourceUrl") ?? "").trim();
        const link = entered ? extractLinkFromText(entered) : null;
        setNoLink(Boolean(entered) && !link);
        if (entered && !link) {
          return;
        }
        submit.mutate({ text: String(data.get("recipeText") ?? ""), url: link });
      }}
    >
      <Field data-invalid={Boolean(submit.error)}>
        <FieldLabel htmlFor="capture-text" className="text-[15px]">
          {t("entry.text.label")}
        </FieldLabel>
        <Textarea
          id="capture-text"
          name="recipeText"
          rows={7}
          className="rounded-xl bg-background text-base"
          required
          placeholder={t("entry.text.placeholder")}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="capture-text-url">{t("entry.text.sourceLabel")}</FieldLabel>
        <Input
          id="capture-text-url"
          name="sourceUrl"
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onPaste={pasteLinkOnly}
          placeholder="https://…"
          className="h-12 rounded-xl bg-background text-base"
        />
        <FieldDescription>{t("entry.text.sourceHint")}</FieldDescription>
        <FieldError>{noLink ? t("entry.link.noLink") : errorMessage(submit.error)}</FieldError>
      </Field>
      <Button type="submit" size="xl" className="sm:self-start" disabled={submit.isPending}>
        {submit.isPending ? <Spinner data-icon="inline-start" /> : null}
        {t("entry.text.submit")}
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
  const { t } = useTranslation("capture");
  const [mode, setMode] = useState<Mode>("link");

  return (
    <section className="flex flex-col gap-5" aria-label={t("entry.label")}>
      <div
        className="grid grid-cols-4 gap-0.5 rounded-2xl bg-muted p-1"
        role="group"
        aria-label={t("entry.modesLabel")}
      >
        {MODES.map(({ mode: option, label, icon: Icon }) => (
          <button
            key={option}
            type="button"
            aria-pressed={mode === option}
            onClick={() => setMode(option)}
            className={cn(
              "flex min-h-14 min-w-0 flex-col max-[365px]:text-[11px] items-center justify-center gap-0.5 rounded-xl text-xs font-semibold text-muted-foreground transition-colors sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm",
              mode === option
                ? "bg-primary text-primary-foreground shadow-card"
                : "hover:text-foreground",
            )}
          >
            <Icon aria-hidden="true" className="size-5 sm:size-4" />
            {t(label)}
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
          <p className="text-[15px]">{t("entry.write.intro")}</p>
          <Link
            href="/recipes/new"
            onClick={() => onCaptured?.()}
            className={cn(buttonVariants({ size: "xl" }), "sm:self-start")}
          >
            {t("entry.write.action")}
          </Link>
        </div>
      ) : null}
    </section>
  );
}
