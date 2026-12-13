"use client";

import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import Cropper, { type Area } from "react-easy-crop";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { useServerMessage } from "@/i18n/use-server-message";
import { cropToJpeg, PhotoError, type PhotoErrorKey } from "@/lib/photo-upload";
import { cn } from "@/lib/utils";

/**
 * The text of a failed photo action in the interface language: the key of a
 * `PhotoError`, a message of the server (translated at display), else `fallback`.
 */
export function usePhotoErrorMessage() {
  const { t } = useTranslation("capture");
  const { message } = useServerMessage();

  return useCallback(
    (error: unknown, fallback: PhotoErrorKey = "photoError.saveFailed"): string => {
      if (error instanceof PhotoError) {
        return t(error.key);
      }
      return error instanceof Error && error.message ? message(error.message) : t(fallback);
    },
    [t, message],
  );
}

/**
 * Crop step for a Recipe image: drag and pinch (or zoom with the slider) to
 * cut the dish picture out of a full page photo. Cropping happens in the
 * browser on a canvas; `onDone` receives the JPEG (or the uncropped photo
 * when the member keeps the whole photo).
 */
const ASPECTS = [
  { label: "4:3", value: 4 / 3 },
  { label: null, value: 1 },
  { label: "4:5", value: 4 / 5 },
];

export function PhotoCropSheet({
  src,
  title,
  onDone,
  onCancel,
  wholePhoto,
  initialAspect,
}: {
  /** Image to crop (blob URL or same-origin Media URL); the sheet is open while set. */
  src: string | null;
  title: string;
  onDone: (photo: Blob) => Promise<void> | void;
  onCancel: () => void;
  /** The uncropped photo, offered as "Use whole photo". */
  wholePhoto?: Blob | null;
  /**
   * An extra shape offered first and preselected, for example the full
   * video frame: at zoom 1 its crop is the whole picture.
   */
  initialAspect?: { label: string; value: number };
}) {
  const { t } = useTranslation("capture");
  const photoErrorMessage = usePhotoErrorMessage();
  const aspects = [...(initialAspect ? [initialAspect] : []), ...ASPECTS].map((option) => ({
    ...option,
    label: option.label ?? t("crop.square"),
  }));
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [aspect, setAspect] = useState(aspects[0].value);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finish(photo: () => Promise<Blob>) {
    setBusy(true);
    setError(null);
    try {
      await onDone(await photo());
      setCrop({ x: 0, y: 0 });
      setZoom(1);
    } catch (cause) {
      setError(photoErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={src !== null}
      onOpenChange={(open) => {
        if (!open && !busy) {
          setError(null);
          onCancel();
        }
      }}
    >
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[96dvh] w-full max-w-xl gap-0 overflow-y-auto rounded-t-3xl border-0 bg-background pb-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-6 sm:rounded-3xl"
        data-testid="photo-crop-sheet"
      >
        <SheetHeader className="px-5 pt-4 pb-2">
          <SheetTitle className="text-xl font-semibold">{title}</SheetTitle>
          <SheetDescription>
            {t("crop.hint")}
          </SheetDescription>
        </SheetHeader>
        {src ? (
          <div className="flex flex-col gap-3 px-5 pt-2">
            <div className="relative h-[min(60dvh,26rem)] w-full overflow-hidden rounded-2xl bg-black">
              <Cropper
                image={src}
                crop={crop}
                zoom={zoom}
                aspect={aspect}
                minZoom={1}
                maxZoom={5}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={(_, pixels) => setArea(pixels)}
              />
            </div>
            <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
              {t("crop.zoom")}
              <input
                type="range"
                min={1}
                max={5}
                step={0.05}
                value={zoom}
                onChange={(event) => setZoom(Number(event.target.value))}
                className="h-11 flex-1 accent-primary"
              />
            </label>
            <div className="flex gap-2" role="group" aria-label={t("crop.shape")}>
              {aspects.map((option) => (
                <Button
                  key={option.label}
                  type="button"
                  size="touch"
                  variant={aspect === option.value ? "default" : "outline"}
                  aria-pressed={aspect === option.value}
                  className="flex-1"
                  onClick={() => setAspect(option.value)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <Button
                type="button"
                size="xl"
                disabled={busy || !area}
                onClick={() => finish(() => cropToJpeg(src, area!))}
              >
                {busy ? <Spinner data-icon="inline-start" /> : null}
                {t("crop.useCrop")}
              </Button>
              {wholePhoto ? (
                <Button
                  type="button"
                  size="xl"
                  variant="outline"
                  disabled={busy}
                  onClick={() => finish(async () => wholePhoto)}
                >
                  {t("crop.useWhole")}
                </Button>
              ) : null}
              <Button
                type="button"
                size="xl"
                variant="ghost"
                disabled={busy}
                className={cn(!wholePhoto && "sm:ml-auto")}
                onClick={onCancel}
              >
                {t("actions.cancel", { ns: "common" })}
              </Button>
            </div>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
