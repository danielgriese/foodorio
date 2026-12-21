"use client";
/* eslint-disable i18n/no-hardcoded-ui-text -- PROTOTYPE: plain English strings for the Wine screens sketch (#75). */

// PROTOTYPE Variant A, "List Cellar": a dense list with a segmented view
// control. The Wine detail opens as a tall bottom sheet over the list.

import { ChevronRightIcon, GitMergeIcon, PlusIcon, StoreIcon, WineIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { PageBody, PageHeader } from "@/components/page-layout";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import { STYLE_DOT, formatDate, formatPrice, grapeLine, type Wine } from "./data";
import { EstimateMark, JudgmentBadge, JudgmentControl, OutsideLinks, WineLabel, WineOverlays, isEstimate } from "./shared";
import { useWineStore } from "./store";

type View = "cellar" | "all" | "favorites" | "buyAgain" | "shops";

const VIEWS: { key: View; label: string }[] = [
  { key: "cellar", label: "Cellar" },
  { key: "all", label: "All Wines" },
  { key: "favorites", label: "Favorites" },
  { key: "buyAgain", label: "Buy-again list" },
  { key: "shops", label: "Shops" },
];

export function VariantA() {
  const store = useWineStore();
  const [view, setView] = useState<View>("cellar");
  const [shopId, setShopId] = useState<string>();
  const [openId, setOpenId] = useState<string>();
  const [hideNotForUs, setHideNotForUs] = useState(true);

  const { registerOpenWine } = store;
  useEffect(() => registerOpenWine(setOpenId), [registerOpenWine]);

  const counts: Record<View, number> = {
    cellar: store.wines.filter((w) => store.cellarCount(w.id) > 0).length,
    all: store.wines.length,
    favorites: store.wines.filter((w) => w.judgment === "Favorite").length,
    buyAgain: store.buyAgain.length,
    shops: store.shops.length,
  };

  let list: Wine[] = [];
  if (view === "cellar") list = store.wines.filter((w) => store.cellarCount(w.id) > 0);
  if (view === "all") list = store.wines.filter((w) => !hideNotForUs || w.judgment !== "Not for us");
  if (view === "favorites") list = store.wines.filter((w) => w.judgment === "Favorite");
  if (view === "buyAgain") list = store.buyAgain;
  if (view === "shops" && shopId) list = store.shopWines(shopId);
  const shop = store.shop(shopId);

  return (
    <>
      <PageHeader
        title="Wine"
        actions={
          <Button size="touch" onClick={() => store.setOverlay({ kind: "capture" })}>
            <PlusIcon /> Add Wine
          </Button>
        }
      >
        <div className="mx-auto w-full max-w-7xl overflow-x-auto px-4 pb-3 scrollbar-none sm:px-6 lg:px-10">
          <div role="tablist" aria-label="Wine views" className="flex w-max items-center rounded-full bg-secondary p-0.5">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                role="tab"
                aria-selected={view === v.key}
                type="button"
                onClick={() => {
                  setView(v.key);
                  setShopId(undefined);
                }}
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  view === v.key ? "bg-foreground text-background" : "text-secondary-foreground hover:bg-accent",
                )}
              >
                {v.label}
                <span className="text-xs tabular-nums opacity-70">{counts[v.key]}</span>
              </button>
            ))}
          </div>
        </div>
      </PageHeader>

      <PageBody className="pb-28">
        {view === "cellar" ? (
          <p className="pt-1 pb-3 text-sm text-muted-foreground">
            <span className="font-semibold text-foreground tabular-nums">{store.totalBottles} Bottles</span> in the Cellar,{" "}
            {counts.cellar} Wines
          </p>
        ) : null}
        {view === "all" ? (
          <label className="flex items-center gap-2 pt-1 pb-3 text-sm text-muted-foreground">
            <input type="checkbox" className="size-4" checked={hideNotForUs} onChange={(e) => setHideNotForUs(e.target.checked)} />
            Hide “Not for us”
          </label>
        ) : null}
        {view === "buyAgain" ? (
          <p className="pt-1 pb-3 text-sm text-muted-foreground">Good or Favorite, and no Bottles left in the Cellar.</p>
        ) : null}

        {view === "shops" && !shop ? (
          <ul className="flex flex-col divide-y rounded-3xl bg-card shadow-card">
            {store.shops.map((s) => {
              const wines = store.shopWines(s.id);
              const none = wines.filter((w) => store.cellarCount(w.id) === 0).length;
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => setShopId(s.id)} className="flex min-h-16 w-full items-center gap-3 px-4 text-left">
                    <StoreIcon className="size-5 text-muted-foreground" />
                    <span className="flex-1">
                      <span className="block font-semibold">{s.name}</span>
                      <span className="block text-sm text-muted-foreground">
                        {wines.length} Wines to look for{none ? `, ${none} with no Bottles left` : ""}
                      </span>
                    </span>
                    <ChevronRightIcon className="size-4 text-muted-foreground" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}

        {view === "shops" && shop ? (
          <div className="pt-1 pb-3">
            <button type="button" onClick={() => setShopId(undefined)} className="text-sm font-medium text-primary">
              All Shops
            </button>
            <h2 className="mt-1 font-heading text-xl font-semibold">What to look for at {shop.name}</h2>
            <p className="text-sm text-muted-foreground">Good and Favorite Wines bought here. No Bottles left first.</p>
          </div>
        ) : null}

        {view !== "shops" || shop ? (
          <ul className="flex flex-col divide-y rounded-3xl bg-card shadow-card">
            {list.map((wine) => (
              <WineRow key={wine.id} wine={wine} view={view} onOpen={() => setOpenId(wine.id)} />
            ))}
            {list.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">No Wines here.</li> : null}
          </ul>
        ) : null}
      </PageBody>

      <Sheet open={!!openId} onOpenChange={(open) => (open ? null : setOpenId(undefined))}>
        <SheetContent
          side="bottom"
          className="data-[side=bottom]:h-[92dvh] gap-0 overflow-y-auto rounded-t-[2.2rem] p-0 sm:inset-x-auto sm:left-1/2 sm:w-[34rem] sm:-translate-x-1/2"
        >
          {openId && store.wine(openId) ? <WineSheetBody wine={store.wine(openId)!} /> : null}
        </SheetContent>
      </Sheet>
      <WineOverlays />
    </>
  );
}

function WineRow({ wine, view, onOpen }: { wine: Wine; view: View; onOpen: () => void }) {
  const store = useWineStore();
  const count = store.cellarCount(wine.id);
  const vintages = store.cellarVintages(wine.id);
  const last = store.lastPurchase(wine.id);
  const lastShop = store.shop(last?.shopId);
  const noted = store.notesOf(wine.id)[0];

  let meta: string;
  if (view === "buyAgain" || view === "shops") {
    meta = lastShop ? `${lastShop.name} · ${formatPrice(last?.price) ?? "no price"}` : "Shop unknown";
    if (!last && noted?.place) meta = `Shop unknown · tasted at ${noted.place}`;
  } else if (count > 0) {
    meta = vintages.map((v) => `${v.vintage ?? "NV"} ×${v.count}`).join("  ");
  } else {
    meta = wine.region ?? wine.country;
  }

  return (
    <li className={cn("flex items-center gap-3 py-2.5 pr-2 pl-3", wine.judgment === "Not for us" && "opacity-60")}>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <div className="w-11 shrink-0 overflow-hidden rounded-md shadow-card ring-1 ring-black/5">
          <WineLabel wine={wine} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] leading-5 font-semibold">{wine.producer}</p>
          <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
            <span className="size-2 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: STYLE_DOT[wine.style] }} />
            <span className="truncate">{wine.name ?? wine.appellation ?? wine.style}</span>
          </p>
          <p className="truncate text-xs text-muted-foreground tabular-nums">{meta}</p>
        </div>
        {view === "shops" && count === 0 ? (
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">None left</span>
        ) : (
          <JudgmentBadge judgment={wine.judgment} compact />
        )}
      </button>
      {count > 0 ? (
        <button
          type="button"
          onClick={() => store.startTakeOut(wine.id)}
          aria-label={`Take a Bottle out of ${wine.producer}`}
          className="flex h-11 min-w-14 flex-col items-center justify-center rounded-xl border bg-background text-xs leading-none font-medium hover:bg-muted"
        >
          <span className="text-base font-semibold tabular-nums">{count}</span>
          <span className="text-[10px] text-muted-foreground">Take out</span>
        </button>
      ) : null}
    </li>
  );
}

function WineSheetBody({ wine }: { wine: Wine }) {
  const store = useWineStore();
  const vintages = store.cellarVintages(wine.id);
  const purchases = store.purchasesOf(wine.id);
  const notes = store.notesOf(wine.id);

  return (
    <div className="flex flex-col gap-6 px-5 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <div className="flex gap-4 pr-8">
        <div className="w-24 shrink-0 overflow-hidden rounded-xl shadow-card ring-1 ring-black/5">
          <WineLabel wine={wine} />
        </div>
        <div className="min-w-0">
          <SheetTitle className="font-heading text-2xl leading-tight font-semibold tracking-tight">{wine.producer}</SheetTitle>
          {wine.name ? <p className="text-muted-foreground">{wine.name}</p> : null}
          <p className="mt-2 text-sm capitalize">
            {wine.style}
            {isEstimate(wine, "style") ? <EstimateMark /> : null}
          </p>
        </div>
      </div>

      <JudgmentControl value={wine.judgment} onChange={(j) => store.setJudgment(wine.id, j)} />

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h3 className="font-heading text-lg font-semibold">In the Cellar</h3>
          <span className="text-sm text-muted-foreground tabular-nums">{store.cellarCount(wine.id)} Bottles</span>
        </div>
        {vintages.length ? (
          <ul className="flex flex-col divide-y rounded-2xl border">
            {vintages.map((v) => (
              <li key={v.vintage ?? "nv"} className="flex items-center gap-3 py-1.5 pr-1.5 pl-4">
                <span className="flex-1 font-medium tabular-nums">{v.vintage ?? "Unknown vintage"}</span>
                <span className="text-sm text-muted-foreground tabular-nums">×{v.count}</span>
                <Button variant="outline" size="touch" onClick={() => store.takeOut(wine.id, v.vintage)}>
                  <WineIcon /> Take out
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No Bottles in the Cellar.</p>
        )}
        <Button variant="secondary" size="touch" className="self-start" onClick={() => store.setOverlay({ kind: "addBottles", wineId: wine.id })}>
          <PlusIcon /> Add Bottles
        </Button>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-heading text-lg font-semibold">About</h3>
        <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Grapes</dt>
          <dd>
            {grapeLine(wine)}
            {isEstimate(wine, "grapes") ? <EstimateMark /> : null}
          </dd>
          <dt className="text-muted-foreground">Region</dt>
          <dd>
            {wine.region ?? "Unknown"}
            {isEstimate(wine, "region") ? <EstimateMark /> : null}
          </dd>
          {wine.appellation ? (
            <>
              <dt className="text-muted-foreground">Appellation</dt>
              <dd>
                {wine.appellation}
                {isEstimate(wine, "appellation") ? <EstimateMark /> : null}
              </dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">Country</dt>
          <dd>
            {wine.country}
            {isEstimate(wine, "country") ? <EstimateMark /> : null}
          </dd>
        </dl>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-heading text-lg font-semibold">Wine purchases</h3>
        {purchases.length ? (
          <ul className="flex flex-col divide-y text-sm">
            {purchases.map((p) => (
              <li key={p.id} className="grid grid-cols-[1fr_auto] gap-x-3 py-2">
                <span className="font-medium">{store.shop(p.shopId)?.name ?? "Gift"}</span>
                <span className="text-right tabular-nums">
                  {p.count} × {formatPrice(p.price) ?? "–"}
                </span>
                <span className="text-muted-foreground">{formatDate(p.date)}</span>
                <span className="text-right text-muted-foreground tabular-nums">{p.vintage ?? "NV"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Never bought. Shop unknown.</p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-heading text-lg font-semibold">Wine notes</h3>
        {notes.map((n) => (
          <div key={n.id} className="rounded-2xl bg-secondary/60 p-3 text-sm">
            <p>{n.text}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {n.member} · {formatDate(n.date)}
              {n.vintage ? ` · ${n.vintage}` : ""}
              {n.place ? ` · ${n.place}` : ""}
            </p>
          </div>
        ))}
        {notes.length === 0 ? <p className="text-sm text-muted-foreground">No Wine notes yet.</p> : null}
      </section>

      <OutsideLinks wine={wine} />

      <Button variant="ghost" size="touch" className="self-start text-muted-foreground" onClick={() => store.setOverlay({ kind: "merge", wineId: wine.id })}>
        <GitMergeIcon /> Merge with another Wine
      </Button>
    </div>
  );
}
