"use client";
/* eslint-disable i18n/no-hardcoded-ui-text -- PROTOTYPE: plain English strings for the Wine Capture sketch (#74, #75). */

// PROTOTYPE: clickable Wine Capture walkthrough, shared by every variant.
// The camera and the label read are stubs: the member picks a fake label.

import {
  ArrowLeftIcon,
  CameraIcon,
  CheckIcon,
  ImageIcon,
  NotebookPenIcon,
  ShoppingBagIcon,
  WineIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

import { ME, TODAY, wineTitle, type EstimateField, type LabelArt, type Wine, type WineGrape, type WineJudgment, type WineStyle } from "./data";
import { EstimateMark, JudgmentControl, WineLabel, WineNoteFields, WinePurchaseForm } from "./shared";
import { useWineStore } from "./store";

type FakeLabel = {
  key: string;
  hint: string;
  producer: string;
  name?: string;
  /** What Foodorio cleared from the name, and why. */
  cleared?: string;
  vintage?: number;
  style: WineStyle;
  grapes: WineGrape[];
  region?: string;
  appellation?: string;
  country: string;
  estimates: EstimateField[];
  label: LabelArt;
  matchId?: string;
};

const FAKE_LABELS: FakeLabel[] = [
  {
    key: "hiss",
    hint: "A new Wine (PIWI grape)",
    producer: "Weingut Hiss",
    name: "Cabertin",
    vintage: 2022,
    style: "red",
    grapes: [{ written: "Cabertin" }],
    region: "Baden",
    country: "Germany",
    estimates: ["region", "style"],
    label: { paper: "#ece6dc", ink: "#3a1820", accent: "#7d2a3a", motif: "block" },
  },
  {
    key: "keller",
    hint: "One you have, read with another split",
    producer: "Keller",
    name: "Riesling Von der Fels",
    vintage: 2023,
    style: "white",
    grapes: [{ written: "Riesling", grape: "Riesling" }],
    region: "Rheinhessen",
    country: "Germany",
    estimates: ["region"],
    label: { paper: "#f4efe4", ink: "#1f2a44", accent: "#b89b5e", motif: "frame" },
    matchId: "keller-vdf",
  },
  {
    key: "cantemerle",
    hint: "Name is only the appellation",
    producer: "Château Cantemerle",
    cleared: "Haut-Médoc",
    vintage: 2020,
    style: "red",
    grapes: [
      { written: "Cabernet Sauvignon", grape: "Cabernet Sauvignon", share: 60 },
      { written: "Merlot", grape: "Merlot", share: 40 },
    ],
    region: "Bordeaux",
    appellation: "Haut-Médoc",
    country: "France",
    estimates: ["grapes", "region"],
    label: { paper: "#f3ede2", ink: "#4a1420", accent: "#a88a4a", motif: "frame" },
    matchId: "cantemerle",
  },
];

type Step = "front" | "back" | "reading" | "review" | "match" | "last";
type LastChoice = "bought" | "drinking" | "save";

export function WineCapture() {
  const store = useWineStore();
  const [step, setStep] = useState<Step>("front");
  const [picked, setPicked] = useState<FakeLabel>();
  const [hasBack, setHasBack] = useState(false);
  const [producer, setProducer] = useState("");
  const [name, setName] = useState("");
  const [vintage, setVintage] = useState("");
  const [targetId, setTargetId] = useState<string>();
  const [usePhoto, setUsePhoto] = useState(false);
  const [choice, setChoice] = useState<LastChoice>();
  const [note, setNote] = useState("");
  const [place, setPlace] = useState("");
  const [judgment, setJudgment] = useState<WineJudgment>("Unrated");

  const close = () => store.setOverlay({ kind: "none" });

  useEffect(() => {
    if (step !== "reading") return;
    const timer = setTimeout(() => setStep("review"), 2200);
    return () => clearTimeout(timer);
  }, [step]);

  const pick = (label: FakeLabel) => {
    setPicked(label);
    setProducer(label.producer);
    setName(label.name ?? "");
    setVintage(label.vintage ? String(label.vintage) : "");
    setStep("back");
  };

  const match = picked?.matchId ? store.wine(picked.matchId) : undefined;
  const existing = targetId ? store.wine(targetId) : undefined;

  const finish = (purchase?: Parameters<React.ComponentProps<typeof WinePurchaseForm>["onSubmit"]>[0]) => {
    if (!picked) return;
    let wineId = targetId;
    if (!wineId) {
      wineId = `new-${Date.now()}`;
      const wine: Wine = {
        id: wineId,
        producer: producer.trim() || picked.producer,
        name: name.trim() || undefined,
        style: picked.style,
        grapes: picked.grapes,
        region: picked.region,
        appellation: picked.appellation,
        country: picked.country,
        estimates: picked.estimates,
        judgment: choice === "drinking" ? judgment : "Unrated",
        label: picked.label,
        hasBackLabel: hasBack,
        addedOn: TODAY,
      };
      store.addWine(wine);
    } else if (choice === "drinking") {
      store.setJudgment(wineId, judgment);
    }
    if (purchase) store.addPurchase({ wineId, ...purchase });
    if (choice === "drinking") {
      store.addNote({
        wineId,
        member: ME,
        text: note.trim() || "Tasted.",
        vintage: vintage ? Number(vintage) : undefined,
        date: TODAY,
        place: place.trim() || undefined,
      });
    }
    close();
    store.showToast(targetId ? "Wine updated" : "Wine saved to the Wine collection");
    const id = wineId;
    setTimeout(() => store.openWine(id), 0);
  };

  const back = () => {
    const order: Step[] = ["front", "back", "review", "match", "last"];
    if (step === "last" && !match) return setStep("review");
    const i = order.indexOf(step);
    if (i <= 0) return close();
    setStep(order[i - 1]);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background pt-safe pb-safe" role="dialog" aria-label="Wine Capture">
      <header className="sticky top-0 z-10 flex min-h-14 items-center gap-2 bg-background/92 px-2 backdrop-blur-xl">
        <Button variant="ghost" size="icon-touch" aria-label="Back" onClick={back} disabled={step === "reading"}>
          <ArrowLeftIcon />
        </Button>
        <p className="flex-1 text-center text-sm font-medium text-muted-foreground">Wine Capture</p>
        <Button variant="ghost" size="icon-touch" aria-label="Leave the Wine Capture" onClick={close}>
          <XIcon />
        </Button>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-8">
        {step === "front" ? (
          <div className="flex flex-1 flex-col gap-5">
            <div className="relative mt-2 flex aspect-[5/4] items-center justify-center overflow-hidden rounded-[2rem] bg-[oklch(0.2_0.015_50)]">
              <div className="aspect-[4/5] h-4/5 rounded-xl border-2 border-dashed border-white/50" />
              <p className="absolute bottom-5 text-sm text-white/80">Fit the front label in the frame</p>
            </div>
            <div>
              <p className="text-sm font-medium">Prototype: pick a fake front label</p>
              <div className="mt-2 grid grid-cols-3 gap-3">
                {FAKE_LABELS.map((label) => (
                  <button key={label.key} type="button" onClick={() => pick(label)} className="flex flex-col gap-1.5 text-left">
                    <div className="overflow-hidden rounded-xl shadow-card ring-1 ring-black/5">
                      <WineLabel wine={{ producer: label.producer, name: label.name ?? label.cleared, label: label.label }} vintage={label.vintage} />
                    </div>
                    <span className="text-xs leading-tight text-muted-foreground">{label.hint}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-auto grid grid-cols-[1fr_auto] gap-2">
              <Button size="xl" onClick={() => pick(FAKE_LABELS[0])}>
                <CameraIcon /> Take the front photo
              </Button>
              <Button variant="outline" size="xl" aria-label="Choose from library" onClick={() => pick(FAKE_LABELS[0])}>
                <ImageIcon />
              </Button>
            </div>
          </div>
        ) : null}

        {step === "back" && picked ? (
          <div className="flex flex-1 flex-col gap-5">
            <h2 className="mt-2 font-heading text-2xl font-semibold tracking-tight">Add the back label?</h2>
            <p className="text-muted-foreground">
              The back often names the grapes and the region. Foodorio reads both photos together.
            </p>
            <div className="flex gap-3">
              <div className="w-32 overflow-hidden rounded-xl shadow-card">
                <WineLabel wine={{ producer: picked.producer, name: picked.name ?? picked.cleared, label: picked.label }} vintage={picked.vintage} />
              </div>
              <button
                type="button"
                onClick={() => setHasBack(true)}
                className={cn(
                  "flex w-32 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed text-sm text-muted-foreground",
                  hasBack && "border-solid border-primary/45 bg-accent text-accent-foreground",
                )}
              >
                {hasBack ? <CheckIcon className="size-5" /> : <CameraIcon className="size-5" />}
                {hasBack ? "Added" : "Back label"}
              </button>
            </div>
            <div className="mt-auto grid gap-2">
              {hasBack ? (
                <Button size="xl" onClick={() => setStep("reading")}>
                  Read the label
                </Button>
              ) : (
                <>
                  <Button size="xl" onClick={() => setHasBack(true)}>
                    <CameraIcon /> Add the back label
                  </Button>
                  <Button variant="ghost" size="xl" onClick={() => setStep("reading")}>
                    Skip
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : null}

        {step === "reading" ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <Spinner className="size-7 text-primary" />
            <p className="font-heading text-xl font-semibold">Reading the label</p>
            <p className="max-w-64 text-sm text-muted-foreground">Foodorio reads the photos and looks the Wine up. About 5 seconds.</p>
          </div>
        ) : null}

        {step === "review" && picked ? (
          <div className="flex flex-col gap-5">
            <div className="mt-2 flex gap-3">
              <div className="w-28 overflow-hidden rounded-xl shadow-card">
                <WineLabel wine={{ producer, name, label: picked.label }} vintage={picked.vintage} />
              </div>
              {hasBack ? (
                <div className="flex w-20 items-center justify-center self-stretch rounded-xl bg-muted text-xs text-muted-foreground">Back</div>
              ) : null}
              <p className="self-end text-xs text-muted-foreground">Tap a photo to change the crop.</p>
            </div>
            <div className="flex flex-col gap-3 rounded-3xl bg-accent/60 p-4 ring-1 ring-primary/20">
              <p className="text-sm font-medium text-accent-foreground">Check the producer and the name</p>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Producer
                <Input className="bg-card" value={producer} onChange={(e) => setProducer(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Name <span className="font-normal text-muted-foreground">optional, for example the cuvée</span>
                <Input className="bg-card" value={name} placeholder="No name" onChange={(e) => setName(e.target.value)} />
              </label>
              {picked.cleared ? (
                <p className="text-xs text-accent-foreground/80">
                  Foodorio cleared “{picked.cleared}” from the name: it is the appellation.
                </p>
              ) : null}
            </div>
            <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-3 text-sm">
              <dt className="text-muted-foreground">Vintage</dt>
              <dd>
                <Input inputMode="numeric" value={vintage} onChange={(e) => setVintage(e.target.value)} className="h-9 w-28" />
              </dd>
              <ReviewRow label="Wine style" value={picked.style.charAt(0).toUpperCase() + picked.style.slice(1)} estimate={picked.estimates.includes("style")} />
              <ReviewRow
                label="Grapes"
                value={picked.grapes.map((g) => `${g.written}${g.share ? ` ${g.share}%` : ""}${g.grape ? "" : " (not in the Grape catalog)"}`).join(", ")}
                estimate={picked.estimates.includes("grapes")}
              />
              <ReviewRow label="Region" value={picked.region} estimate={picked.estimates.includes("region")} />
              <ReviewRow label="Appellation" value={picked.appellation} estimate={picked.estimates.includes("appellation")} />
              <ReviewRow label="Country" value={picked.country} estimate={picked.estimates.includes("country")} />
            </dl>
            <Button size="xl" className="mt-2" onClick={() => setStep(match ? "match" : "last")}>
              Continue
            </Button>
          </div>
        ) : null}

        {step === "match" && match ? (
          <div className="flex flex-1 flex-col gap-5">
            <h2 className="mt-2 font-heading text-2xl font-semibold tracking-tight text-balance">
              Is this your {wineTitle(match)}?
            </h2>
            <div className="flex items-center gap-4 rounded-3xl bg-card p-3 shadow-card">
              <div className="w-20 overflow-hidden rounded-lg">
                <WineLabel wine={match} />
              </div>
              <div className="min-w-0">
                <p className="font-semibold">{match.producer}</p>
                <p className="text-sm text-muted-foreground">{match.name ?? "No name"}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {store.cellarCount(match.id)} in the Cellar · {match.judgment}
                </p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              You read “{producer}{name ? ` / ${name}` : ""}”. Foodorio never merges on its own.
            </p>
            <div className="mt-auto grid gap-2">
              <Button
                size="xl"
                onClick={() => {
                  setTargetId(match.id);
                  setStep("last");
                }}
              >
                Yes, it is this Wine
              </Button>
              <Button
                variant="outline"
                size="xl"
                onClick={() => {
                  setTargetId(undefined);
                  setStep("last");
                }}
              >
                No, a new Wine
              </Button>
            </div>
          </div>
        ) : null}

        {step === "last" && picked ? (
          <div className="flex flex-col gap-4">
            <h2 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
              {existing ? wineTitle(existing) : `${producer}${name ? ` ${name}` : ""}`}
            </h2>
            {existing ? <p className="-mt-2 text-sm text-muted-foreground">Adds to the Wine you already have.</p> : null}
            {existing ? (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" checked={usePhoto} onChange={(e) => setUsePhoto(e.target.checked)} className="size-5" />
                Use this photo as the label image
              </label>
            ) : null}
            <div className="grid gap-2">
              {(
                [
                  { key: "bought", icon: ShoppingBagIcon, title: "We bought it", text: "Adds a Wine purchase and its Bottles to the Cellar." },
                  { key: "drinking", icon: WineIcon, title: "We're drinking it", text: "A Wine note with today and the place, for example a restaurant." },
                  { key: "save", icon: NotebookPenIcon, title: "Just save it", text: "Keeps the Wine in the Wine collection." },
                ] as const
              ).map((option) => (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={choice === option.key}
                  onClick={() => setChoice(option.key)}
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border bg-card p-4 text-left transition-colors",
                    choice === option.key && "border-primary/45 bg-accent",
                  )}
                >
                  <option.icon className="mt-0.5 size-5 shrink-0" />
                  <span>
                    <span className="block font-semibold">{option.title}</span>
                    <span className="block text-sm text-muted-foreground">{option.text}</span>
                  </span>
                </button>
              ))}
            </div>
            {choice === "bought" ? (
              <div className="rounded-3xl bg-card p-4 shadow-card">
                <WinePurchaseForm
                  defaultVintage={vintage ? Number(vintage) : undefined}
                  submitLabel="Save"
                  onSubmit={(input) => finish(input)}
                />
              </div>
            ) : null}
            {choice === "drinking" ? (
              <div className="flex flex-col gap-4 rounded-3xl bg-card p-4 shadow-card">
                <JudgmentControl value={judgment} onChange={setJudgment} />
                <WineNoteFields text={note} onText={setNote} place={place} onPlace={setPlace} showPlace />
                <Button size="xl" onClick={() => finish()}>
                  Save
                </Button>
              </div>
            ) : null}
            {choice === "save" ? (
              <Button size="xl" onClick={() => finish()}>
                Save
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ReviewRow({ label, value, estimate }: { label: string; value?: string; estimate: boolean }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>
        {value ?? <span className="text-muted-foreground">Unknown</span>}
        {value && estimate ? <EstimateMark /> : null}
      </dd>
    </>
  );
}
