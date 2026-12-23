"use client";

import {
  ArrowLeftIcon,
  CameraIcon,
  type LucideIcon,
  NotebookPenIcon,
  ShoppingBagIcon,
  WineIcon,
  XIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Spinner } from "@/components/ui/spinner";
import { cropToJpeg, shrinkForUpload } from "@/lib/photo-upload";
import { cn } from "@/lib/utils";
import type { WineCaptureInput } from "@/wines/wine-collection";
import {
  LABEL_ASPECT,
  labelCrop,
  likelyWines,
  type WineJudgment,
  wineTitle,
} from "@/wines/wine-model";

import { PhotoCropSheet, usePhotoErrorMessage } from "../photo-crop-sheet";
import { useReadWineLabel, useSaveWineCapture, useWineCollection } from "./wine-data";
import {
  toWineDraft,
  toWineInput,
  VintageField,
  type WineDraft,
  WineFields,
  WineNoteForm,
  WinePurchaseForm,
} from "./wine-forms";
import { FormError, JudgmentControl, WineImage } from "./wine-parts";
import { cellarCount, type Wine, wineHref } from "./wine-state";

type Step = "front" | "back" | "reading" | "review" | "match" | "finish";
type Ending = "bought" | "drinking" | "save";
type Photo = { blob: Blob; url: string };

const ENDINGS: { ending: Ending; icon: LucideIcon }[] = [
  { ending: "bought", icon: ShoppingBagIcon },
  { ending: "drinking", icon: WineIcon },
  { ending: "save", icon: NotebookPenIcon },
];

/** The front photo cut to the label the read found, else to its centre. */
async function cropLabel(photo: Photo, box: number[] | null): Promise<Blob> {
  const image = new Image();
  image.src = photo.url;
  await image.decode();
  return cropToJpeg(
    photo.url,
    labelCrop(box, { width: image.naturalWidth, height: image.naturalHeight }),
  );
}

/**
 * Wine Capture: front label, optional back label, read, review, "Is this
 * your Wine?", and what to do with it. Nothing is stored before the last
 * step, so leaving discards everything.
 */
export function WineCaptureApp() {
  const { t } = useTranslation("wine");
  const router = useRouter();
  const photoError = usePhotoErrorMessage();
  const { data } = useWineCollection();
  const read = useReadWineLabel();
  const save = useSaveWineCapture();
  const [step, setStep] = useState<Step>("front");
  const [front, setFront] = useState<Photo | null>(null);
  const [back, setBack] = useState<Photo | null>(null);
  const [cropped, setCropped] = useState<Photo | null>(null);
  const [cropping, setCropping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string[]>([]);
  const [draft, setDraft] = useState<WineDraft>(() => toWineDraft({}));
  const [vintage, setVintage] = useState("");
  const [existing, setExisting] = useState<Wine | null>(null);
  const [useNewImage, setUseNewImage] = useState(false);
  const [ending, setEnding] = useState<Ending | null>(null);
  const [judgment, setJudgment] = useState<WineJudgment>("unrated");
  const urls = useRef<string[]>([]);

  useEffect(() => {
    const made = urls.current;
    return () => made.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const toPhoto = (blob: Blob): Photo => {
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    return { blob, url };
  };
  const leave = () => router.push("/wine");
  const matches = likelyWines(draft, data?.wines ?? []);

  async function choose(file: File, side: "front" | "back") {
    setError(null);
    try {
      const [small] = await shrinkForUpload([file]);
      const photo = toPhoto(small);
      if (side === "front") {
        setFront(photo);
        setCropped(null);
        setStep("back");
      } else {
        setBack(photo);
        await readLabel(photo);
      }
    } catch (cause) {
      setError(photoError(cause));
    }
  }

  async function readLabel(backPhoto: Photo | null) {
    if (!front) return;
    setStep("reading");
    const reading = await read
      .mutateAsync({ front: front.blob, back: backPhoto?.blob ?? null })
      .catch(() => null);

    setDraft(toWineDraft(reading ?? {}));
    setVintage(reading?.vintage ? String(reading.vintage) : "");
    setNotice(
      reading
        ? [
            ...(reading.severalWines ? [t("capture.severalWines")] : []),
            ...(reading.clearedName
              ? [t("capture.clearedName", { name: reading.clearedName })]
              : []),
            ...(reading.producer ? [] : [t("capture.noProducer")]),
          ]
        : [t("capture.notRead")],
    );
    try {
      setCropped(toPhoto(await cropLabel(front, reading?.labelBox ?? null)));
    } catch {
      setCropped(front);
    }
    setStep("review");
  }

  async function finish(extra: Pick<WineCaptureInput, "purchase" | "note" | "judgment">) {
    setError(null);
    try {
      const wineId = await save.mutateAsync({
        capture: {
          ...extra,
          wineId: existing?.id ?? null,
          wine: toWineInput(draft),
          useNewImage,
        },
        front: existing && !useNewImage ? null : (cropped?.blob ?? null),
        back: existing && !useNewImage ? null : (back?.blob ?? null),
      });
      const list = extra.purchase ? "/wine" : "/wine/all";
      router.replace(`${wineHref(list, {})}?wine=${wineId}`);
    } catch (cause) {
      setError(photoError(cause));
    }
  }

  function goBack() {
    setError(null);
    if (step === "back") setStep("front");
    else if (step === "review") setStep("back");
    else if (step === "match") setStep("review");
    else if (step === "finish") setStep(matches.length > 0 ? "match" : "review");
    else leave();
  }

  function pick(wine: Wine | null) {
    setExisting(wine);
    setUseNewImage(false);
    setJudgment(wine?.judgment ?? "unrated");
    setEnding(null);
    setStep("finish");
  }

  const title = wineTitle(existing ?? { producer: draft.producer, name: draft.name || null });
  const photoButton = (side: "front" | "back", text: string, testId: string) => (
    <label
      className={cn(
        buttonVariants({ size: "xl" }),
        "cursor-pointer focus-within:ring-3 focus-within:ring-ring/50",
      )}
    >
      <CameraIcon data-icon="inline-start" aria-hidden="true" />
      {text}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        data-testid={testId}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void choose(file, side);
        }}
      />
    </label>
  );
  const heading = (text: string) => (
    <h2 className="font-heading text-2xl font-semibold tracking-tight text-balance">{text}</h2>
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 bg-background/90 pt-safe backdrop-blur-xl">
        <div className="mx-auto flex min-h-14 w-full max-w-xl items-center gap-2 px-2">
          <Button
            variant="ghost"
            size="icon-touch"
            aria-label={t("actions.back", { ns: "common" })}
            disabled={step === "reading" || save.isPending}
            onClick={goBack}
          >
            <ArrowLeftIcon aria-hidden="true" />
          </Button>
          <h1 className="flex-1 text-center text-sm font-medium text-muted-foreground">
            {t("capture.title")}
          </h1>
          <Button
            variant="ghost"
            size="icon-touch"
            aria-label={t("capture.leave")}
            onClick={leave}
          >
            <XIcon aria-hidden="true" />
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pt-2 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {step === "front" ? (
          <>
            {heading(t("capture.frontTitle"))}
            <p className="text-muted-foreground">{t("capture.frontHint")}</p>
            <div
              aria-hidden="true"
              className="mx-auto flex aspect-[3/4] w-52 items-center justify-center rounded-3xl border-2 border-dashed bg-secondary text-muted-foreground"
            >
              <WineIcon strokeWidth={1.25} className="size-16" />
            </div>
            <div className="mt-auto grid gap-2">
              <FormError>{error}</FormError>
              {photoButton("front", t("capture.frontAction"), "wine-front")}
              <Button
                variant="ghost"
                size="xl"
                onClick={() => {
                  setFront(null);
                  setBack(null);
                  setCropped(null);
                  setNotice([]);
                  setDraft(toWineDraft({}));
                  setStep("review");
                }}
              >
                {t("capture.withoutPhoto")}
              </Button>
            </div>
          </>
        ) : null}

        {step === "back" && front ? (
          <>
            {heading(t("capture.backTitle"))}
            <p className="text-muted-foreground">{t("capture.backHint")}</p>
            <div className="mx-auto flex gap-3">
              {[front, back].map((photo) =>
                photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a local blob
                  <img
                    key={photo.url}
                    src={photo.url}
                    alt=""
                    className="aspect-[3/4] w-40 rounded-2xl object-cover shadow-card"
                  />
                ) : null,
              )}
            </div>
            <div className="mt-auto grid gap-2">
              <FormError>{error}</FormError>
              {photoButton("back", t("capture.backAction"), "wine-back")}
              <Button
                variant="ghost"
                size="xl"
                onClick={() => {
                  setBack(null);
                  void readLabel(null);
                }}
              >
                {t("skip")}
              </Button>
            </div>
          </>
        ) : null}

        {step === "reading" ? (
          <div
            role="status"
            className="flex flex-1 flex-col items-center justify-center gap-4 text-center"
          >
            <Spinner className="size-7 text-primary" />
            {heading(t("capture.reading"))}
            <p className="max-w-64 text-muted-foreground">{t("capture.readingHint")}</p>
          </div>
        ) : null}

        {step === "review" ? (
          <form
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (matches.length > 0) setStep("match");
              else pick(null);
            }}
          >
            {heading(t("capture.reviewTitle"))}
            {notice.map((text) => (
              <p key={text} role="status" className="rounded-2xl bg-secondary px-4 py-3 text-sm">
                {text}
              </p>
            ))}
            {cropped ? (
              <div className="flex items-end gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local blob */}
                <img
                  src={cropped.url}
                  alt={t("capture.frontPhoto")}
                  className="aspect-[3/4] w-28 rounded-xl object-cover shadow-card"
                />
                <Button variant="outline" size="touch" onClick={() => setCropping(true)}>
                  {t("capture.changeCrop")}
                </Button>
              </div>
            ) : null}
            <WineFields
              value={draft}
              onChange={setDraft}
              afterName={<VintageField value={vintage} onChange={setVintage} />}
            />
            <Button type="submit" size="xl" disabled={!draft.producer.trim()}>
              {t("actions.continue", { ns: "common" })}
            </Button>
          </form>
        ) : null}

        {step === "match" ? (
          <>
            {heading(t("capture.matchTitle", { count: matches.length }))}
            <p className="text-muted-foreground">
              {t("capture.matchHint", {
                name: wineTitle({ producer: draft.producer, name: draft.name || null }),
              })}
            </p>
            <ul className="grid gap-2">
              {matches.map((wine) => (
                <li key={wine.id}>
                  <button
                    type="button"
                    onClick={() => pick(wine)}
                    className="flex w-full items-center gap-4 rounded-2xl border bg-card p-3 text-left transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <WineImage wine={wine} className="w-16 rounded-lg" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-semibold">{wine.producer}</span>
                      {wine.name ? <span className="text-muted-foreground">{wine.name}</span> : null}
                      <span className="text-sm text-muted-foreground">
                        {t("capture.matchBottles", { count: cellarCount(wine) })}
                      </span>
                    </span>
                    <span className="text-sm font-medium text-primary">{t("capture.matchYes")}</span>
                  </button>
                </li>
              ))}
            </ul>
            <Button variant="outline" size="xl" className="mt-auto" onClick={() => pick(null)}>
              {t("capture.matchNo")}
            </Button>
          </>
        ) : null}

        {step === "finish" ? (
          <>
            {heading(title)}
            {existing ? (
              <>
                <p className="-mt-3 text-muted-foreground">{t("capture.addsToExisting")}</p>
                {cropped ? (
                  <label className="flex min-h-11 items-center gap-3">
                    <Checkbox
                      checked={useNewImage}
                      onCheckedChange={(checked) => setUseNewImage(checked === true)}
                    />
                    {t("capture.useNewImage")}
                  </label>
                ) : null}
              </>
            ) : null}
            <div className="grid gap-2">
              {ENDINGS.map(({ ending: option, icon: Icon }) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={ending === option}
                  onClick={() => {
                    setError(null);
                    setEnding(option);
                  }}
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border bg-card p-4 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    ending === option && "border-primary/45 bg-accent",
                  )}
                >
                  <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                  <span>
                    <span className="block font-semibold">{t(`capture.${option}`)}</span>
                    <span className="block text-sm text-muted-foreground">
                      {t(`capture.${option}Hint`)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            {ending === "bought" ? (
              <WinePurchaseForm
                initial={{ vintage: vintage ? Number(vintage) : null }}
                shops={data?.shops ?? []}
                submitLabel={t("actions.save", { ns: "common" })}
                busy={save.isPending}
                error={error}
                onSubmit={(purchase) => void finish({ purchase })}
              />
            ) : null}
            {ending === "drinking" ? (
              <div className="flex flex-col gap-4">
                <JudgmentControl value={judgment} onChange={setJudgment} />
                <WineNoteForm
                  needsText={false}
                  initialVintage={vintage ? Number(vintage) : null}
                  submitLabel={t("actions.save", { ns: "common" })}
                  busy={save.isPending}
                  error={error}
                  onSubmit={(note) => void finish({ note, judgment })}
                />
              </div>
            ) : null}
            {ending === "save" ? (
              <>
                <FormError>{error}</FormError>
                <Button size="xl" disabled={save.isPending} onClick={() => void finish({})}>
                  {t("actions.save", { ns: "common" })}
                </Button>
              </>
            ) : null}
          </>
        ) : null}
      </main>

      <PhotoCropSheet
        key={front?.url ?? "none"}
        src={cropping && front ? front.url : null}
        title={t("capture.cropTitle")}
        wholePhoto={front?.blob}
        initialAspect={{ label: "3:4", value: LABEL_ASPECT }}
        onCancel={() => setCropping(false)}
        onDone={(photo) => {
          setCropped(toPhoto(photo));
          setCropping(false);
        }}
      />
    </div>
  );
}
