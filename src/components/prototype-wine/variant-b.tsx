"use client";
/* eslint-disable i18n/no-hardcoded-ui-text -- PROTOTYPE: plain English strings for the Wine screens sketch (#75). */

// PROTOTYPE Variant B, "Label wall": the labels carry the screen, like the
// Recipe library. The Wine detail is a full page with a sticky action bar.

import { ArrowLeftIcon, ChevronDownIcon, GitMergeIcon, HeartIcon, PlusIcon, StoreIcon, WineIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { PageBody, PageHeader } from "@/components/page-layout";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import { formatDate, formatPrice, type Wine } from "./data";
import { EstimateMark, JudgmentControl, OutsideLinks, WineLabel, WineOverlays, isEstimate } from "./shared";
import { useWineStore } from "./store";

type View = "cellar" | "all" | "favorites" | "buyAgain";

const chip = (active: boolean) =>
  cn(
    "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
    active ? "border-primary/45 bg-accent text-accent-foreground" : "bg-card",
  );

export function VariantB() {
  const store = useWineStore();
  const [view, setView] = useState<View>("cellar");
  const [shopId, setShopId] = useState<string>();
  const [openId, setOpenId] = useState<string>();

  const { registerOpenWine } = store;
  useEffect(
    () =>
      registerOpenWine((id) => {
        setOpenId(id);
        window.scrollTo(0, 0);
      }),
    [registerOpenWine],
  );

  const open = openId ? store.wine(openId) : undefined;
  if (open) {
    return (
      <>
        <WinePage wine={open} onBack={() => setOpenId(undefined)} />
        <WineOverlays />
      </>
    );
  }

  const shop = store.shop(shopId);
  let list: Wine[];
  if (shop) list = store.shopWines(shop.id);
  else if (view === "cellar") list = store.wines.filter((w) => store.cellarCount(w.id) > 0);
  else if (view === "favorites") list = store.wines.filter((w) => w.judgment === "Favorite");
  else if (view === "buyAgain") list = store.buyAgain;
  else list = store.wines;

  const views: { key: View; label: string; count: number }[] = [
    { key: "cellar", label: "Cellar", count: store.totalBottles },
    { key: "all", label: "All Wines", count: store.wines.length },
    { key: "favorites", label: "Favorites", count: store.wines.filter((w) => w.judgment === "Favorite").length },
    { key: "buyAgain", label: "Buy-again list", count: store.buyAgain.length },
  ];

  return (
    <>
      <PageHeader
        title={shop ? `At ${shop.name}` : "Wine"}
        actions={
          <Button size="icon-touch" aria-label="Add Wine" onClick={() => store.setOverlay({ kind: "capture" })}>
            <PlusIcon />
          </Button>
        }
      >
        <div className="mx-auto flex w-full max-w-7xl gap-2 overflow-x-auto px-4 pb-3 scrollbar-none sm:px-6 lg:px-10">
          {views.map((v) => (
            <button
              key={v.key}
              type="button"
              aria-pressed={!shop && view === v.key}
              onClick={() => {
                setView(v.key);
                setShopId(undefined);
              }}
              className={chip(!shop && view === v.key)}
            >
              {v.label}
              <span className="text-xs text-muted-foreground tabular-nums">{v.count}</span>
            </button>
          ))}
          <DropdownMenu>
            <DropdownMenuTrigger render={<button type="button" className={chip(!!shop)} />}>
              <StoreIcon className="size-4" />
              {shop ? shop.name : "At a Shop"}
              <ChevronDownIcon className="size-4 opacity-70" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {store.shops.map((s) => (
                <DropdownMenuItem key={s.id} onClick={() => setShopId(s.id)}>
                  {s.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </PageHeader>

      <PageBody className="pb-28">
        <p className="pb-4 text-sm text-muted-foreground">
          {shop
            ? "Good and Favorite Wines bought here. No Bottles left first."
            : view === "cellar"
              ? `${store.totalBottles} Bottles of ${list.length} Wines`
              : view === "buyAgain"
                ? "Good or Favorite, and none in the Cellar."
                : `${list.length} Wines`}
        </p>
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 xl:grid-cols-5">
          {list.map((wine) => (
            <LabelTile key={wine.id} wine={wine} shopMode={!!shop || view === "buyAgain"} onOpen={() => setOpenId(wine.id)} />
          ))}
        </div>
      </PageBody>
      <WineOverlays />
    </>
  );
}

function LabelTile({ wine, shopMode, onOpen }: { wine: Wine; shopMode: boolean; onOpen: () => void }) {
  const store = useWineStore();
  const count = store.cellarCount(wine.id);
  const last = store.lastPurchase(wine.id);
  const lastShop = store.shop(last?.shopId);
  const vintages = store.cellarVintages(wine.id);
  const notFor = wine.judgment === "Not for us";

  return (
    <div className="group relative flex flex-col gap-2">
      <button type="button" onClick={onOpen} className="text-left">
        <div
          className={cn(
            "relative overflow-hidden rounded-[1.8rem] shadow-card ring-1 ring-black/5 transition-transform group-hover:-translate-y-0.5",
            notFor && "opacity-60 grayscale",
          )}
        >
          <WineLabel wine={wine} />
          {wine.judgment === "Favorite" ? (
            <span className="absolute top-2.5 right-2.5 flex size-8 items-center justify-center rounded-full bg-white/90">
              <HeartIcon className="size-4 fill-primary text-primary" />
            </span>
          ) : null}
          {shopMode && count === 0 ? (
            <span className="absolute top-2.5 left-2.5 rounded-full bg-black/60 px-2 py-0.5 text-xs font-medium text-white backdrop-blur-md">
              None left
            </span>
          ) : null}
        </div>
        <p className="mt-2 line-clamp-2 text-[15px] leading-5 font-semibold">{wine.producer}</p>
        <p className="truncate text-[13px] text-muted-foreground">
          {shopMode
            ? lastShop
              ? `${lastShop.name} · ${formatPrice(last?.price) ?? ""}`
              : "Shop unknown"
            : notFor
              ? "Not for us"
              : (wine.name ?? wine.appellation ?? wine.region)}
        </p>
      </button>
      {count > 0 ? (
        <button
          type="button"
          onClick={() => store.startTakeOut(wine.id)}
          aria-label={`Take a Bottle out of ${wine.producer}`}
          className="absolute bottom-[3.6rem] left-2.5 flex h-9 items-center gap-1.5 rounded-full bg-black/60 pr-3 pl-2.5 text-sm font-semibold text-white backdrop-blur-md hover:bg-black/70"
          title={vintages.map((v) => `${v.vintage ?? "NV"} ×${v.count}`).join(", ")}
        >
          <WineIcon className="size-4" />
          <span className="tabular-nums">{count}</span>
          <span className="font-medium opacity-80">· Take out</span>
        </button>
      ) : null}
    </div>
  );
}

function WinePage({ wine, onBack }: { wine: Wine; onBack: () => void }) {
  const store = useWineStore();
  const count = store.cellarCount(wine.id);
  const vintages = store.cellarVintages(wine.id);
  const purchases = store.purchasesOf(wine.id);
  const notes = store.notesOf(wine.id);

  return (
    <div className="flex flex-1 flex-col pb-[calc(8rem+env(safe-area-inset-bottom))]">
      <div className="relative pt-safe" style={{ background: `color-mix(in oklch, ${wine.label.paper} 70%, var(--background))` }}>
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Wine"
          className="absolute top-[calc(0.75rem+env(safe-area-inset-top))] left-3 flex size-11 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md"
        >
          <ArrowLeftIcon className="size-5" />
        </button>
        <div className="mx-auto w-52 pt-14 pb-12 sm:w-60">
          <div className="overflow-hidden rounded-lg shadow-[0_18px_40px_-18px_oklch(0.3_0.03_50/55%)]">
            <WineLabel wine={wine} />
          </div>
        </div>
      </div>

      <div className="relative -mt-6 flex flex-col gap-7 rounded-t-[2.2rem] bg-background px-4 pt-6 sm:px-6">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-7">
          <div>
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance">{wine.producer}</h1>
            <p className="text-lg text-muted-foreground">{wine.name ?? "No name"}</p>
          </div>

          <JudgmentControl value={wine.judgment} onChange={(j) => store.setJudgment(wine.id, j)} />

          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-border shadow-card">
            <Fact label="Wine style" value={wine.style} estimate={isEstimate(wine, "style")} />
            <Fact label="Country" value={wine.country} estimate={isEstimate(wine, "country")} />
            <Fact label="Region" value={wine.region} estimate={isEstimate(wine, "region")} />
            <Fact label="Appellation" value={wine.appellation} estimate={isEstimate(wine, "appellation")} />
            <div className="col-span-2 bg-card p-3.5">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Wine grapes{isEstimate(wine, "grapes") ? <EstimateMark /> : null}
              </p>
              <div className="mt-2 flex flex-col gap-1.5">
                {wine.grapes.map((g) => (
                  <div key={g.written} className="flex items-center gap-2 text-sm">
                    <span className="flex-1">
                      {g.written}
                      {g.grape && g.grape !== g.written ? <span className="text-muted-foreground"> ({g.grape})</span> : null}
                      {!g.grape ? <span className="text-muted-foreground"> · not in the Grape catalog</span> : null}
                    </span>
                    {g.share !== undefined ? (
                      <>
                        <span className="h-1.5 w-20 overflow-hidden rounded-full bg-secondary">
                          <span className="block h-full rounded-full bg-primary/70" style={{ width: `${g.share}%` }} />
                        </span>
                        <span className="w-9 text-right tabular-nums">{g.share}%</span>
                      </>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <section>
            <h2 className="font-heading text-xl font-semibold">Bottles</h2>
            {vintages.length ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {vintages.map((v) => (
                  <div key={v.vintage ?? "nv"} className="flex flex-col items-center rounded-2xl bg-card px-4 py-2.5 shadow-card">
                    <span className="font-heading text-xl font-semibold tabular-nums">{v.vintage ?? "NV"}</span>
                    <span className="text-xs text-muted-foreground">
                      {v.count} {v.count === 1 ? "Bottle" : "Bottles"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">None in the Cellar.</p>
            )}
          </section>

          <section>
            <h2 className="font-heading text-xl font-semibold">Wine purchases</h2>
            {purchases.length ? (
              <div className="mt-3 flex gap-3 overflow-x-auto pb-1 scrollbar-none">
                {purchases.map((p) => (
                  <div key={p.id} className="flex w-40 shrink-0 flex-col rounded-2xl bg-card p-3.5 shadow-card">
                    <span className="truncate text-sm font-semibold">{store.shop(p.shopId)?.name ?? "Gift"}</span>
                    <span className="mt-2 font-heading text-2xl font-semibold tabular-nums">{formatPrice(p.price) ?? "–"}</span>
                    <span className="text-xs text-muted-foreground">
                      {p.count} × {p.vintage ?? "NV"} · {formatDate(p.date)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Never bought. Shop unknown.</p>
            )}
          </section>

          <section>
            <h2 className="font-heading text-xl font-semibold">Wine notes</h2>
            <div className="mt-3 flex flex-col gap-4">
              {notes.map((n) => (
                <figure key={n.id} className="flex gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent font-heading font-semibold text-accent-foreground">
                    {n.member.charAt(0)}
                  </span>
                  <div>
                    <blockquote className="text-[15px]">{n.text}</blockquote>
                    <figcaption className="mt-0.5 text-xs text-muted-foreground">
                      {n.member} · {formatDate(n.date)}
                      {n.vintage ? ` · ${n.vintage}` : ""}
                      {n.place ? ` · ${n.place}` : ""}
                    </figcaption>
                  </div>
                </figure>
              ))}
              {notes.length === 0 ? <p className="text-sm text-muted-foreground">No Wine notes yet.</p> : null}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-heading text-xl font-semibold">Find it again</h2>
            <OutsideLinks wine={wine} />
          </section>

          <Button variant="ghost" size="touch" className="self-start text-muted-foreground" onClick={() => store.setOverlay({ kind: "merge", wineId: wine.id })}>
            <GitMergeIcon /> Merge with another Wine
          </Button>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 border-t bg-background/92 px-4 py-3 shadow-bar backdrop-blur-xl lg:bottom-0 lg:left-[17rem]">
        <div className="mx-auto grid max-w-2xl grid-cols-[auto_1fr] gap-2">
          <Button variant="outline" size="xl" onClick={() => store.setOverlay({ kind: "addBottles", wineId: wine.id })}>
            <PlusIcon /> Add Bottles
          </Button>
          <Button size="xl" disabled={count === 0} onClick={() => store.startTakeOut(wine.id)}>
            <WineIcon /> {count ? `Take out a Bottle · ${count} left` : "No Bottles in the Cellar"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Fact({ label, value, estimate }: { label: string; value?: string; estimate: boolean }) {
  return (
    <div className="bg-card p-3.5">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="mt-1 text-[15px] font-medium capitalize">
        {value ?? <span className="font-normal text-muted-foreground normal-case">Unknown</span>}
        {value && estimate ? <EstimateMark /> : null}
      </p>
    </div>
  );
}
