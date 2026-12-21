"use client";
/* eslint-disable i18n/no-hardcoded-ui-text -- PROTOTYPE: plain English strings for the Wine screens sketch (#75). */

// PROTOTYPE: pieces every Wine variant uses. The flows here are decided
// (#73, #74); the variants differ in structure around them.

import {
  ExternalLinkIcon,
  HeartIcon,
  MinusIcon,
  PlusIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import {
  JUDGMENTS,
  ME,
  TODAY,
  vivinoUrl,
  wineSearcherUrl,
  wineTitle,
  type EstimateField,
  type Wine,
  type WineJudgment,
} from "./data";
import { WineCapture } from "./capture";
import { useWineStore } from "./store";

// ---------- label image ----------

function splitLines(text: string, max: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last && (last + " " + word).length <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines.slice(0, 3);
}

/** A generated label: colour block plus the producer in serif. 4:5. */
export function WineLabel({
  wine,
  vintage,
  className,
}: {
  wine: Pick<Wine, "producer" | "name" | "label">;
  vintage?: number;
  className?: string;
}) {
  const { paper, ink, accent, motif } = wine.label;
  const producer = splitLines(wine.producer, 13);
  const name = wine.name ? splitLines(wine.name.toUpperCase(), 18) : [];
  const onAccent = motif === "band" || motif === "block";
  const textY = motif === "block" ? 128 : motif === "crest" ? 116 : 92;
  const producerInk = motif === "band" ? paper : ink;

  return (
    <svg
      viewBox="0 0 160 200"
      role="img"
      aria-label={`Label of ${wineTitle(wine)}`}
      className={cn("block h-auto w-full", className)}
    >
      <rect width="160" height="200" fill={paper} />
      {motif === "frame" ? (
        <>
          <rect x="10" y="10" width="140" height="180" fill="none" stroke={accent} strokeWidth="1.5" />
          <rect x="15" y="15" width="130" height="170" fill="none" stroke={accent} strokeWidth="0.6" />
          <path d="M60 52 L80 38 L100 52" fill="none" stroke={accent} strokeWidth="1.5" />
        </>
      ) : null}
      {motif === "band" ? <rect x="0" y="62" width="160" height="70" fill={accent} /> : null}
      {motif === "block" ? <rect x="0" y="0" width="160" height="96" fill={accent} /> : null}
      {motif === "crest" ? (
        <>
          <circle cx="80" cy="62" r="26" fill="none" stroke={accent} strokeWidth="2" />
          <text
            x="80"
            y="72"
            textAnchor="middle"
            className="font-heading"
            fontSize="28"
            fontWeight="600"
            fill={ink}
          >
            {wine.producer.replace(/^(Domaine|Château|Weingut|Cantina|Kellerei|Tenuta)\s+/, "").charAt(0)}
          </text>
        </>
      ) : null}
      {motif === "stripe" ? <rect x="0" y="0" width="22" height="200" fill={accent} /> : null}
      {producer.map((line, i) => (
        <text
          key={line}
          x={motif === "stripe" ? 91 : 80}
          y={textY + i * 19 - (producer.length - 1) * 9}
          textAnchor="middle"
          className="font-heading"
          fontSize="17"
          fontWeight="600"
          fill={producerInk}
        >
          {line}
        </text>
      ))}
      {name.map((line, i) => (
        <text
          key={line}
          x={motif === "stripe" ? 91 : 80}
          y={(onAccent && motif === "band" ? 152 : textY + producer.length * 10 + 16) + i * 12}
          textAnchor="middle"
          fontSize="8.5"
          letterSpacing="1.6"
          fill={ink}
          opacity="0.85"
        >
          {line}
        </text>
      ))}
      {vintage ? (
        <text x="80" y="182" textAnchor="middle" className="font-heading" fontSize="12" fill={ink} opacity="0.8">
          {vintage}
        </text>
      ) : null}
    </svg>
  );
}

// ---------- small marks ----------

export function EstimateMark() {
  return (
    <span className="ml-1.5 inline-flex rounded-full bg-muted px-1.5 py-0.5 align-middle text-[11px] font-normal text-muted-foreground">
      Estimate
    </span>
  );
}

export function isEstimate(wine: Wine, field: EstimateField) {
  return wine.estimates.includes(field);
}

const JUDGMENT_ICON: Record<WineJudgment, React.ComponentType<{ className?: string }> | null> = {
  Unrated: null,
  "Not for us": ThumbsDownIcon,
  Good: ThumbsUpIcon,
  Favorite: HeartIcon,
};

/** Quiet pill for a Wine judgment. Unrated shows nothing unless `showUnrated`. */
export function JudgmentBadge({
  judgment,
  showUnrated = false,
  compact = false,
  className,
}: {
  judgment: WineJudgment;
  showUnrated?: boolean;
  /** Icon only, with the judgment as its accessible name. */
  compact?: boolean;
  className?: string;
}) {
  if (judgment === "Unrated" && !showUnrated) return null;
  const Icon = JUDGMENT_ICON[judgment];
  if (compact && Icon) {
    return (
      <span title={judgment} className={cn("flex size-7 shrink-0 items-center justify-center rounded-full", judgment === "Favorite" ? "bg-accent" : "bg-secondary text-muted-foreground", className)}>
        <Icon className={cn("size-3.5", judgment === "Favorite" && "fill-primary text-primary")} />
        <span className="sr-only">{judgment}</span>
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs font-medium",
        judgment === "Favorite" && "bg-accent text-accent-foreground",
        judgment === "Good" && "bg-secondary text-secondary-foreground",
        judgment === "Not for us" && "bg-secondary text-muted-foreground",
        judgment === "Unrated" && "bg-secondary text-muted-foreground",
        className,
      )}
    >
      {Icon ? (
        <Icon className={cn("size-3.5", judgment === "Favorite" && "fill-current text-primary")} />
      ) : null}
      {judgment}
    </span>
  );
}

/** The Wine judgment control: four parts on one Oat track. */
export function JudgmentControl({
  value,
  onChange,
  className,
}: {
  value: WineJudgment;
  onChange: (judgment: WineJudgment) => void;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Wine judgment"
      className={cn("grid grid-cols-4 rounded-2xl bg-secondary p-1", className)}
    >
      {JUDGMENTS.map((judgment) => {
        const Icon = JUDGMENT_ICON[judgment];
        const active = value === judgment;
        return (
          <button
            key={judgment}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(judgment)}
            className={cn(
              "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-xs font-medium transition-colors",
              active ? "bg-card text-foreground shadow-card" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {Icon ? (
              <Icon
                className={cn(
                  "size-4",
                  active && judgment === "Favorite" && "fill-primary text-primary",
                )}
              />
            ) : (
              <span className="size-4 rounded-full border border-dashed border-current" />
            )}
            {judgment}
          </button>
        );
      })}
    </div>
  );
}

export function OutsideLinks({ wine, className }: { wine: Wine; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      <a
        href={vivinoUrl(wine)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-9 items-center gap-1.5 rounded-full border bg-card px-3.5 text-sm font-medium hover:bg-muted"
      >
        Search on Vivino <ExternalLinkIcon className="size-3.5 text-muted-foreground" />
      </a>
      <a
        href={wineSearcherUrl(wine)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-9 items-center gap-1.5 rounded-full border bg-card px-3.5 text-sm font-medium hover:bg-muted"
      >
        Search on Wine-Searcher <ExternalLinkIcon className="size-3.5 text-muted-foreground" />
      </a>
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
}) {
  return (
    <div className="flex items-center gap-1 rounded-full border bg-card p-1">
      <button
        type="button"
        aria-label="Fewer"
        onClick={() => onChange(Math.max(min, value - 1))}
        className="flex size-9 items-center justify-center rounded-full hover:bg-muted"
      >
        <MinusIcon className="size-4" />
      </button>
      <span className="w-8 text-center text-base font-semibold tabular-nums">{value}</span>
      <button
        type="button"
        aria-label="More"
        onClick={() => onChange(value + 1)}
        className="flex size-9 items-center justify-center rounded-full hover:bg-muted"
      >
        <PlusIcon className="size-4" />
      </button>
    </div>
  );
}

// ---------- forms used by sheets and the Capture ----------

export function WinePurchaseForm({
  defaultVintage,
  submitLabel,
  onSubmit,
}: {
  defaultVintage?: number;
  submitLabel: string;
  onSubmit: (input: {
    count: number;
    vintage?: number;
    shopId?: string;
    newShopName?: string;
    price?: number;
    date: string;
  }) => void;
}) {
  const { shops } = useWineStore();
  const [count, setCount] = useState(1);
  const [vintage, setVintage] = useState(defaultVintage ? String(defaultVintage) : "");
  const [shopId, setShopId] = useState<string>();
  const [newShop, setNewShop] = useState("");
  const [price, setPrice] = useState("");
  const [date, setDate] = useState(TODAY);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({
          count,
          vintage: vintage ? Number(vintage) : undefined,
          shopId,
          newShopName: shopId ? undefined : newShop,
          price: price ? Number(price.replace(",", ".")) : undefined,
          date,
        });
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">Bottles</span>
        <Stepper value={count} onChange={setCount} />
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Vintage <span className="font-normal text-muted-foreground">optional</span>
        <Input inputMode="numeric" placeholder="e.g. 2021" value={vintage} onChange={(e) => setVintage(e.target.value)} />
      </label>
      <div className="flex flex-col gap-1.5 text-sm font-medium">
        Shop <span className="font-normal text-muted-foreground">optional. No Shop and no price means a gift.</span>
        <div className="flex flex-wrap gap-2">
          {shops.map((shop) => (
            <button
              key={shop.id}
              type="button"
              aria-pressed={shopId === shop.id}
              onClick={() => setShopId(shopId === shop.id ? undefined : shop.id)}
              className={cn(
                "h-9 rounded-full border px-3.5 text-sm font-medium transition-colors",
                shopId === shop.id ? "border-primary/45 bg-accent text-accent-foreground" : "bg-card",
              )}
            >
              {shop.name}
            </button>
          ))}
        </div>
        {shopId ? null : (
          <Input placeholder="Or type a new Shop" value={newShop} onChange={(e) => setNewShop(e.target.value)} />
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Price per Bottle
          <Input inputMode="decimal" placeholder="€" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Date
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <Button type="submit" size="xl" className="w-full">
        {submitLabel}
      </Button>
    </form>
  );
}

export function WineNoteFields({
  text,
  onText,
  place,
  onPlace,
  showPlace = false,
}: {
  text: string;
  onText: (value: string) => void;
  place?: string;
  onPlace?: (value: string) => void;
  showPlace?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Wine note <span className="font-normal text-muted-foreground">optional</span>
        <Textarea
          rows={3}
          placeholder="What did you notice?"
          value={text}
          onChange={(e) => onText(e.target.value)}
        />
      </label>
      {showPlace && onPlace ? (
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Place
          <Input placeholder="e.g. Trattoria da Enzo" value={place ?? ""} onChange={(e) => onPlace(e.target.value)} />
        </label>
      ) : null}
    </div>
  );
}

// ---------- shared overlays ----------

function BottomSheet({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={(next) => (next ? null : onClose())}>
      <SheetContent
        side="bottom"
        className="max-h-[92dvh] overflow-y-auto rounded-t-[2.2rem] pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:w-[30rem] sm:-translate-x-1/2 sm:rounded-[2.2rem]"
      >
        <SheetHeader className="px-5 pt-6">
          <SheetTitle className="font-heading text-xl font-semibold">{title}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : null}
        </SheetHeader>
        <div className="px-5">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

function PickVintageSheet({ wineId }: { wineId: string }) {
  const store = useWineStore();
  const wine = store.wine(wineId);
  if (!wine) return null;
  return (
    <BottomSheet
      open
      onClose={() => store.setOverlay({ kind: "none" })}
      title="Which vintage?"
      description={`The Cellar holds more than one vintage of ${wineTitle(wine)}.`}
    >
      <div className="flex flex-col gap-2">
        {store.cellarVintages(wineId).map(({ vintage, count }) => (
          <button
            key={vintage ?? "nv"}
            type="button"
            onClick={() => store.takeOut(wineId, vintage)}
            className="flex min-h-14 items-center justify-between rounded-2xl border bg-card px-4 text-left hover:bg-muted"
          >
            <span className="font-heading text-xl font-semibold">{vintage ?? "Unknown vintage"}</span>
            <span className="text-sm text-muted-foreground tabular-nums">
              {count} {count === 1 ? "Bottle" : "Bottles"}
            </span>
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}

function HowWasItSheet({ wineId, vintage }: { wineId: string; vintage?: number }) {
  const store = useWineStore();
  const wine = store.wine(wineId);
  const [judgment, setJudgment] = useState<WineJudgment>(wine?.judgment ?? "Unrated");
  const [text, setText] = useState("");
  if (!wine) return null;
  const close = () => store.setOverlay({ kind: "none" });

  return (
    <BottomSheet open onClose={close} title="How was it?" description={`${wineTitle(wine)}${vintage ? ` ${vintage}` : ""}`}>
      <div className="flex flex-col gap-4">
        <JudgmentControl value={judgment} onChange={setJudgment} />
        <WineNoteFields text={text} onText={setText} />
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <Button variant="ghost" size="xl" onClick={close}>
            Skip
          </Button>
          <Button
            size="xl"
            onClick={() => {
              if (judgment !== wine.judgment) store.setJudgment(wine.id, judgment);
              if (text.trim()) store.addNote({ wineId, member: ME, text: text.trim(), vintage, date: TODAY });
              close();
            }}
          >
            Save
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}

function AddBottlesSheet({ wineId }: { wineId: string }) {
  const store = useWineStore();
  const wine = store.wine(wineId);
  if (!wine) return null;
  return (
    <BottomSheet
      open
      onClose={() => store.setOverlay({ kind: "none" })}
      title="Add Bottles"
      description={`A new Wine purchase of ${wineTitle(wine)}.`}
    >
      <WinePurchaseForm
        defaultVintage={store.lastPurchase(wineId)?.vintage}
        submitLabel="Add to the Cellar"
        onSubmit={(input) => {
          store.addPurchase({ wineId, ...input });
          store.setOverlay({ kind: "none" });
          store.showToast(`${input.count} ${input.count === 1 ? "Bottle" : "Bottles"} added to the Cellar`);
        }}
      />
    </BottomSheet>
  );
}

function MergeSheet({ wineId }: { wineId: string }) {
  const store = useWineStore();
  const wine = store.wine(wineId);
  const [query, setQuery] = useState("");
  if (!wine) return null;
  const others = store.wines.filter(
    (w) => w.id !== wineId && wineTitle(w).toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <BottomSheet
      open
      onClose={() => store.setOverlay({ kind: "none" })}
      title="Merge with another Wine"
      description={`Pick the Wine that ${wineTitle(wine)} is the same as. Its Bottles, Wine purchases and Wine notes move there.`}
    >
      <div className="flex flex-col gap-3">
        <Input placeholder="Search your Wines" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
          {others.map((other) => (
            <button
              key={other.id}
              type="button"
              onClick={() => {
                store.merge(wineId, other.id);
                store.setOverlay({ kind: "none" });
                store.showToast(`Merged into ${wineTitle(other)}`);
                store.openWine(other.id);
              }}
              className="flex items-center gap-3 rounded-2xl p-2 text-left hover:bg-muted"
            >
              <div className="w-10 shrink-0 overflow-hidden rounded-md shadow-card">
                <WineLabel wine={other} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{other.producer}</p>
                <p className="truncate text-sm text-muted-foreground">{other.name ?? "No name"}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </BottomSheet>
  );
}

function ToastBar() {
  const { toast, dismissToast } = useWineStore();
  if (!toast) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-[70] flex justify-center px-4">
      <div
        key={toast.id}
        role="status"
        className="pointer-events-auto flex min-h-12 w-full max-w-md items-center gap-2 rounded-2xl bg-foreground py-1.5 pr-1.5 pl-4 text-sm text-background shadow-lg"
      >
        <span className="flex-1">{toast.text}</span>
        {toast.undo ? (
          <button
            type="button"
            onClick={() => {
              toast.undo?.();
              dismissToast();
            }}
            className="flex h-9 items-center gap-1.5 rounded-xl px-3 font-semibold text-background hover:bg-background/15"
          >
            <Undo2Icon className="size-4" /> Undo
          </button>
        ) : null}
        <button
          type="button"
          aria-label="Dismiss"
          onClick={dismissToast}
          className="flex size-9 items-center justify-center rounded-xl hover:bg-background/15"
        >
          <XIcon className="size-4" />
        </button>
      </div>
    </div>
  );
}

/** Mount once per variant: the take-out flow, Add Bottles, merge, Capture, toast. */
export function WineOverlays() {
  const { overlay } = useWineStore();
  return (
    <>
      {overlay.kind === "pickVintage" ? <PickVintageSheet wineId={overlay.wineId} /> : null}
      {overlay.kind === "howWasIt" ? (
        <HowWasItSheet key={`${overlay.wineId}-${overlay.vintage}`} wineId={overlay.wineId} vintage={overlay.vintage} />
      ) : null}
      {overlay.kind === "addBottles" ? <AddBottlesSheet wineId={overlay.wineId} /> : null}
      {overlay.kind === "merge" ? <MergeSheet wineId={overlay.wineId} /> : null}
      {overlay.kind === "capture" ? <WineCapture /> : null}
      <ToastBar />
    </>
  );
}
