"use client";
/* eslint-disable i18n/no-hardcoded-ui-text -- PROTOTYPE: plain English strings for the Wine screens sketch (#75). */

// PROTOTYPE Variant C, "Wine home": a dashboard of entry blocks (Cellar,
// Buy-again list, Shops, latest Wine notes). The Wine detail is a timeline
// of Wine purchases, take-outs and Wine notes.

import {
  ArrowLeftIcon,
  ChevronRightIcon,
  GitMergeIcon,
  MessageSquareTextIcon,
  PlusIcon,
  ShoppingBagIcon,
  StoreIcon,
  WineIcon,
  WineOffIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { PageBody, PageHeader } from "@/components/page-layout";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { formatDate, formatPrice, grapeLine, wineTitle, type Wine } from "./data";
import { EstimateMark, JudgmentBadge, JudgmentControl, OutsideLinks, WineLabel, WineOverlays, isEstimate } from "./shared";
import { useWineStore } from "./store";

type Screen =
  | { kind: "home" }
  | { kind: "list"; view: "cellar" | "all" | "favorites" | "buyAgain" }
  | { kind: "shop"; shopId: string }
  | { kind: "wine"; wineId: string; from: Screen };

const LIST_TITLE = { cellar: "Cellar", all: "All Wines", favorites: "Favorites", buyAgain: "Buy-again list" } as const;

export function VariantC() {
  const store = useWineStore();
  const [screen, setScreen] = useState<Screen>({ kind: "home" });

  const { registerOpenWine } = store;
  useEffect(
    () => registerOpenWine((wineId) => setScreen({ kind: "wine", wineId, from: { kind: "home" } })),
    [registerOpenWine],
  );

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  const openWine = (wineId: string) => setScreen({ kind: "wine", wineId, from: screen });

  let body: React.ReactNode;
  if (screen.kind === "home") body = <WineHome go={setScreen} openWine={openWine} />;
  else if (screen.kind === "list") body = <ListScreen view={screen.view} back={() => setScreen({ kind: "home" })} openWine={openWine} />;
  else if (screen.kind === "shop") body = <ShopScreen shopId={screen.shopId} back={() => setScreen({ kind: "home" })} openWine={openWine} />;
  else {
    const wine = store.wine(screen.wineId);
    body = wine ? <WineTimeline wine={wine} back={() => setScreen(screen.from)} /> : null;
  }

  return (
    <>
      {body}
      <WineOverlays />
    </>
  );
}

function WineHome({ go, openWine }: { go: (s: Screen) => void; openWine: (id: string) => void }) {
  const store = useWineStore();
  const cellarWines = store.wines.filter((w) => store.cellarCount(w.id) > 0);
  const recentNotes = [...store.notes].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const favorites = store.wines.filter((w) => w.judgment === "Favorite").length;

  return (
    <>
      <PageHeader
        title="Wine"
        roomy
        actions={
          <Button size="touch" onClick={() => store.setOverlay({ kind: "capture" })}>
            <PlusIcon /> Add Wine
          </Button>
        }
      />
      <PageBody className="gap-8 pb-28">
        {/* Cellar block */}
        <section className="flex flex-col gap-3">
          <button type="button" onClick={() => go({ kind: "list", view: "cellar" })} className="flex items-end justify-between text-left">
            <span>
              <span className="block font-heading text-[3.25rem] leading-none font-semibold tracking-tight tabular-nums">
                {store.totalBottles}
              </span>
              <span className="text-sm text-muted-foreground">Bottles in the Cellar, {cellarWines.length} Wines</span>
            </span>
            <span className="flex items-center text-sm font-medium text-primary">
              Cellar <ChevronRightIcon className="size-4" />
            </span>
          </button>
          <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:scroll-px-6 scrollbar-none sm:-mx-6 sm:px-6">
            {cellarWines.map((wine) => (
              <div key={wine.id} className="relative w-28 shrink-0 snap-start">
                <button type="button" onClick={() => openWine(wine.id)} className="block w-full text-left">
                  <div className="overflow-hidden rounded-2xl shadow-card ring-1 ring-black/5">
                    <WineLabel wine={wine} />
                  </div>
                  <p className="mt-1.5 truncate text-[13px] font-semibold">{wine.producer}</p>
                </button>
                <button
                  type="button"
                  onClick={() => store.startTakeOut(wine.id)}
                  aria-label={`Take a Bottle out of ${wine.producer}`}
                  className="absolute top-1.5 right-1.5 flex h-8 min-w-8 items-center justify-center gap-1 rounded-full bg-black/60 px-2 text-xs font-semibold text-white backdrop-blur-md"
                >
                  <WineIcon className="size-3.5" />
                  {store.cellarCount(wine.id)}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Buy-again block */}
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-heading text-xl font-semibold">Buy-again list</h2>
            <button type="button" onClick={() => go({ kind: "list", view: "buyAgain" })} className="text-sm font-medium text-primary">
              See all {store.buyAgain.length}
            </button>
          </div>
          <ul className="flex flex-col gap-2">
            {store.buyAgain.slice(0, 3).map((wine) => {
              const last = store.lastPurchase(wine.id);
              const shop = store.shop(last?.shopId);
              return (
                <li key={wine.id}>
                  <button type="button" onClick={() => openWine(wine.id)} className="flex w-full items-center gap-3 rounded-2xl bg-card p-2.5 text-left shadow-card">
                    <div className="w-10 shrink-0 overflow-hidden rounded-md">
                      <WineLabel wine={wine} />
                    </div>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{wineTitle(wine)}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {shop ? `${shop.name} · ${formatPrice(last?.price) ?? ""}` : "Shop unknown"}
                      </span>
                    </span>
                    <JudgmentBadge judgment={wine.judgment} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Shops block */}
        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-xl font-semibold">At a Shop</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {store.shops.map((shop) => {
              const wines = store.shopWines(shop.id);
              return (
                <button
                  key={shop.id}
                  type="button"
                  onClick={() => go({ kind: "shop", shopId: shop.id })}
                  className="flex flex-col gap-3 rounded-3xl border bg-card p-4 text-left hover:bg-muted"
                >
                  <div className="flex -space-x-3">
                    {wines.slice(0, 3).map((w) => (
                      <div key={w.id} className="w-9 overflow-hidden rounded-md ring-2 ring-card">
                        <WineLabel wine={w} />
                      </div>
                    ))}
                    {wines.length === 0 ? <StoreIcon className="size-6 text-muted-foreground" /> : null}
                  </div>
                  <span>
                    <span className="block text-[15px] leading-5 font-semibold">{shop.name}</span>
                    <span className="block text-sm text-muted-foreground">{wines.length} to look for</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Latest notes */}
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-heading text-xl font-semibold">Latest Wine notes</h2>
            <span className="flex gap-3 text-sm font-medium text-primary">
              <button type="button" onClick={() => go({ kind: "list", view: "favorites" })}>
                Favorites {favorites}
              </button>
              <button type="button" onClick={() => go({ kind: "list", view: "all" })}>
                All Wines {store.wines.length}
              </button>
            </span>
          </div>
          {recentNotes.map((note) => {
            const wine = store.wine(note.wineId);
            if (!wine) return null;
            return (
              <button key={note.id} type="button" onClick={() => openWine(wine.id)} className="flex flex-col gap-1 border-b pb-3 text-left">
                <span className="text-[15px]">“{note.text}”</span>
                <span className="text-xs text-muted-foreground">
                  {note.member} on {wineTitle(wine)} · {formatDate(note.date)}
                  {note.place ? ` · ${note.place}` : ""}
                </span>
              </button>
            );
          })}
        </section>
      </PageBody>
    </>
  );
}

function SubHeader({ title, back, sub }: { title: string; back: () => void; sub?: string }) {
  return (
    <PageHeader
      title={title}
      leading={
        <Button variant="ghost" size="icon-touch" aria-label="Back" onClick={back} className="-ml-2">
          <ArrowLeftIcon />
        </Button>
      }
    >
      {sub ? <p className="mx-auto w-full max-w-7xl px-4 pb-2 text-sm text-muted-foreground sm:px-6 lg:px-10">{sub}</p> : null}
    </PageHeader>
  );
}

function CompactRow({ wine, openWine, showShop }: { wine: Wine; openWine: (id: string) => void; showShop?: boolean }) {
  const store = useWineStore();
  const count = store.cellarCount(wine.id);
  const last = store.lastPurchase(wine.id);
  const shop = store.shop(last?.shopId);
  return (
    <li className={cn("flex items-center gap-3 py-2", wine.judgment === "Not for us" && "opacity-60")}>
      <button type="button" onClick={() => openWine(wine.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <div className="w-12 shrink-0 overflow-hidden rounded-md shadow-card">
          <WineLabel wine={wine} />
        </div>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{wine.producer}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {showShop ? (shop ? `${shop.name} · ${formatPrice(last?.price) ?? ""}` : "Shop unknown") : (wine.name ?? wine.region)}
          </span>
        </span>
      </button>
      {count > 0 ? (
        <Button variant="outline" size="touch" onClick={() => store.startTakeOut(wine.id)} aria-label={`Take a Bottle out of ${wine.producer}`}>
          <WineIcon /> <span className="tabular-nums">{count}</span>
        </Button>
      ) : (
        <span className="text-xs text-muted-foreground">None left</span>
      )}
    </li>
  );
}

function ListScreen({ view, back, openWine }: { view: keyof typeof LIST_TITLE; back: () => void; openWine: (id: string) => void }) {
  const store = useWineStore();
  const list =
    view === "cellar"
      ? store.wines.filter((w) => store.cellarCount(w.id) > 0)
      : view === "favorites"
        ? store.wines.filter((w) => w.judgment === "Favorite")
        : view === "buyAgain"
          ? store.buyAgain
          : store.wines;
  return (
    <>
      <SubHeader
        title={LIST_TITLE[view]}
        back={back}
        sub={view === "cellar" ? `${store.totalBottles} Bottles` : view === "buyAgain" ? "Good or Favorite, none in the Cellar" : undefined}
      />
      <PageBody className="pb-28">
        <ul className="flex flex-col divide-y">
          {list.map((wine) => (
            <CompactRow key={wine.id} wine={wine} openWine={openWine} showShop={view === "buyAgain"} />
          ))}
        </ul>
      </PageBody>
    </>
  );
}

function ShopScreen({ shopId, back, openWine }: { shopId: string; back: () => void; openWine: (id: string) => void }) {
  const store = useWineStore();
  const shop = store.shop(shopId);
  const wines = store.shopWines(shopId);
  return (
    <>
      <SubHeader title={shop?.name ?? "Shop"} back={back} sub="What to look for here: Good and Favorite, no Bottles left first." />
      <PageBody className="pb-28">
        <ul className="flex flex-col divide-y">
          {wines.map((wine) => (
            <CompactRow key={wine.id} wine={wine} openWine={openWine} showShop />
          ))}
        </ul>
      </PageBody>
    </>
  );
}

type Event =
  | { kind: "purchase"; date: string; title: string; detail: string }
  | { kind: "takeOut"; date: string; title: string; detail: string }
  | { kind: "note"; date: string; title: string; detail: string };

function WineTimeline({ wine, back }: { wine: Wine; back: () => void }) {
  const store = useWineStore();
  const vintages = store.cellarVintages(wine.id);
  const [aboutOpen, setAboutOpen] = useState(false);

  const events: Event[] = [
    ...store.purchasesOf(wine.id).map((p) => ({
      kind: "purchase" as const,
      date: p.date,
      title: `Bought ${p.count} ${p.count === 1 ? "Bottle" : "Bottles"}${p.vintage ? ` of ${p.vintage}` : ""}`,
      detail: [store.shop(p.shopId)?.name ?? "Gift", formatPrice(p.price) && `${formatPrice(p.price)} each`].filter(Boolean).join(" · "),
    })),
    ...store.takenOutOf(wine.id).map((b) => ({
      kind: "takeOut" as const,
      date: b.takenOutOn!,
      title: `Took out a Bottle${b.vintage ? ` of ${b.vintage}` : ""}`,
      detail: "",
    })),
    ...store.notesOf(wine.id).map((n) => ({
      kind: "note" as const,
      date: n.date,
      title: n.text,
      detail: [n.member, n.vintage, n.place].filter(Boolean).join(" · "),
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const ICON = { purchase: ShoppingBagIcon, takeOut: WineOffIcon, note: MessageSquareTextIcon };

  return (
    <>
      <SubHeader title={wine.producer} back={back} />
      <PageBody className="max-w-2xl gap-6 pb-28">
        <div className="flex gap-4">
          <div className="w-28 shrink-0 overflow-hidden rounded-xl shadow-card ring-1 ring-black/5">
            <WineLabel wine={wine} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="font-heading text-xl leading-tight font-semibold">{wine.name ?? wine.appellation ?? wine.producer}</p>
            <p className="text-sm text-muted-foreground capitalize">
              {wine.style} · {wine.region ?? wine.country}
            </p>
            <button type="button" onClick={() => setAboutOpen(!aboutOpen)} className="self-start text-sm font-medium text-primary">
              {aboutOpen ? "Hide details" : "Grapes, region, appellation"}
            </button>
          </div>
        </div>

        {aboutOpen ? (
          <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 rounded-2xl bg-card p-4 text-sm shadow-card">
            <dt className="text-muted-foreground">Wine style</dt>
            <dd className="capitalize">
              {wine.style}
              {isEstimate(wine, "style") ? <EstimateMark /> : null}
            </dd>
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
            <dt className="text-muted-foreground">Appellation</dt>
            <dd>
              {wine.appellation ?? "Unknown"}
              {wine.appellation && isEstimate(wine, "appellation") ? <EstimateMark /> : null}
            </dd>
            <dt className="text-muted-foreground">Country</dt>
            <dd>
              {wine.country}
              {isEstimate(wine, "country") ? <EstimateMark /> : null}
            </dd>
          </dl>
        ) : null}

        <JudgmentControl value={wine.judgment} onChange={(j) => store.setJudgment(wine.id, j)} />

        <section className="rounded-3xl bg-card p-4 shadow-card">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg font-semibold">In the Cellar</h2>
            <Button variant="ghost" size="touch" onClick={() => store.setOverlay({ kind: "addBottles", wineId: wine.id })}>
              <PlusIcon /> Add Bottles
            </Button>
          </div>
          {vintages.length ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {vintages.map((v) => (
                <button
                  key={v.vintage ?? "nv"}
                  type="button"
                  onClick={() => store.takeOut(wine.id, v.vintage)}
                  className="flex h-11 items-center gap-2 rounded-full border bg-background pr-4 pl-3 text-sm font-medium hover:bg-muted"
                >
                  <WineIcon className="size-4" />
                  <span className="tabular-nums">{v.vintage ?? "NV"}</span>
                  <span className="text-muted-foreground tabular-nums">×{v.count}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">No Bottles in the Cellar.</p>
          )}
          {vintages.length ? <p className="mt-2 text-xs text-muted-foreground">Tap a vintage to take a Bottle out.</p> : null}
        </section>

        <section>
          <h2 className="mb-3 font-heading text-lg font-semibold">History</h2>
          <ol className="relative flex flex-col gap-5 pl-9">
            <span aria-hidden className="absolute top-2 bottom-2 left-[0.9rem] w-px bg-border" />
            {events.map((e, i) => {
              const Icon = ICON[e.kind];
              return (
                <li key={i} className="relative">
                  <span
                    className={cn(
                      "absolute top-0 -left-9 flex size-7 items-center justify-center rounded-full border bg-background",
                      e.kind === "note" && "bg-accent text-accent-foreground",
                    )}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <p className="text-xs text-muted-foreground">{formatDate(e.date)}</p>
                  <p className={cn("text-[15px]", e.kind === "note" ? "" : "font-medium")}>{e.title}</p>
                  {e.detail ? <p className="text-sm text-muted-foreground">{e.detail}</p> : null}
                </li>
              );
            })}
            <li className="relative">
              <span className="absolute top-0 -left-9 flex size-7 items-center justify-center rounded-full border bg-background">
                <PlusIcon className="size-3.5" />
              </span>
              <p className="text-xs text-muted-foreground">{formatDate(wine.addedOn)}</p>
              <p className="text-[15px] font-medium">Added to the Wine collection</p>
            </li>
          </ol>
        </section>

        <OutsideLinks wine={wine} />
        <Button variant="ghost" size="touch" className="self-start text-muted-foreground" onClick={() => store.setOverlay({ kind: "merge", wineId: wine.id })}>
          <GitMergeIcon /> Merge with another Wine
        </Button>
      </PageBody>
    </>
  );
}
