"use client";

import { PlusIcon, SlidersHorizontalIcon, WineIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useEnumLabel } from "@/i18n/enum-labels";
import { formatNumber, useUiLanguage } from "@/i18n/format";
import { useServerMessage } from "@/i18n/use-server-message";
import { cn } from "@/lib/utils";
import { wineTitle } from "@/wines/wine-model";

import { useMe } from "../app-data";
import { MemberAvatar } from "../app-shell";
import { SearchField } from "../library/search-field";
import { filterChipClass } from "../library/library-header-controls";
import { PAGE_WIDTH, PAGE_X, PageHeader } from "../page-layout";
import { useTakeOut } from "./take-out";
import { useWineCollection } from "./wine-data";
import { WineDetailSheet } from "./wine-detail-sheet";
import {
  ActiveWineFilters,
  onlyFavorites,
  WineFilterSheet,
  WineSortMenu,
} from "./wine-filter-controls";
import { ModeSwitch } from "./wine-mode";
import { PRICE_FORMAT, StyleDot, useVintageLabel, WineImage } from "./wine-parts";
import {
  activeWineFilterCount,
  cellarCount,
  cellarVintages,
  filterWines,
  lastPurchase,
  NO_WINE_FILTERS,
  parseWineFilters,
  type Wine,
  type WineFilters,
  wineHref,
  type WineShop,
} from "./wine-state";

/**
 * The two Wine lists: the Cellar (Wines with Bottles, the Wine Home) and
 * All Wines. The URL holds the filters and the open Wine (`?wine=12`), so
 * Back undoes both.
 */
export function WineListApp({ list }: { list: "cellar" | "all" }) {
  const { t } = useTranslation("wine");
  const { t: tLibrary } = useTranslation("library");
  const { errorMessage } = useServerMessage();
  const label = useEnumLabel();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { data: me } = useMe();
  const { data, error, isPending } = useWineCollection();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const takeOut = useTakeOut();
  const inCellar = list === "cellar";
  const filters = useMemo<WineFilters>(() => {
    const parsed = parseWineFilters(new URLSearchParams(params.toString()));
    return inCellar ? { ...parsed, stock: "inCellar" } : parsed;
  }, [inCellar, params]);

  const wines = data?.wines ?? [];
  const shops = data?.shops ?? [];
  const shown = filterWines(wines, filters);
  const openId = Number(params.get("wine"));
  const open = wines.find((wine) => wine.id === openId) ?? null;
  const filterCount = activeWineFilterCount(filters) - (inCellar ? 1 : 0);
  const bottles = shown.reduce((sum, wine) => sum + cellarCount(wine), 0);
  const name = me?.meProductAccess?.user?.membership?.displayName;

  const hrefOf = (next: WineFilters, wineId?: number) => {
    const href = wineHref(pathname, inCellar ? { ...next, stock: null } : next);
    return wineId ? `${href}${href.includes("?") ? "&" : "?"}wine=${wineId}` : href;
  };
  const setFilters = (next: Partial<WineFilters>, { replace = false } = {}) =>
    router[replace ? "replace" : "push"](hrefOf({ ...filters, ...next }), { scroll: false });
  const favorites = onlyFavorites(filters);

  return (
    <>
      <PageHeader
        title={inCellar ? t("cellar.title") : t("all.title")}
        roomy={inCellar}
        className="border-b-border/60"
        actions={
          inCellar && name ? (
            // Phones have no Household tab; the sidebar covers desktop.
            <Link
              href="/household"
              aria-label={t("household", { ns: "home" })}
              className="flex size-11 items-center justify-center rounded-full lg:hidden"
            >
              <MemberAvatar name={name} />
            </Link>
          ) : null
        }
      >
        <div className={cn(PAGE_WIDTH, PAGE_X, "flex flex-col gap-2 pb-2")}>
          {inCellar ? <ModeSwitch className="mb-1 lg:hidden" /> : null}
          <div className="flex items-center gap-2 lg:max-w-[32rem]">
            <SearchField
              label={t("search.label")}
              placeholder={t("search.placeholder")}
              value={filters.text}
              onChange={(text) => setFilters({ text }, { replace: true })}
            />
            <Button
              variant="outline"
              size="icon-touch"
              className="relative shrink-0 bg-card shadow-card"
              aria-label={
                filterCount
                  ? tLibrary("filters.buttonActive", { count: filterCount })
                  : tLibrary("filters.button")
              }
              onClick={() => setFiltersOpen(true)}
            >
              <SlidersHorizontalIcon aria-hidden="true" />
              {filterCount ? (
                <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                  {filterCount}
                </span>
              ) : null}
            </Button>
          </div>
          {inCellar ? null : (
            <div className="scrollbar-none -mx-4 flex items-center gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
              <button
                type="button"
                aria-pressed={favorites}
                className={filterChipClass(favorites)}
                onClick={() => setFilters({ judgments: favorites ? [] : ["favorite"] })}
              >
                {t("all.favorites")}
              </button>
              {(["inCellar", "empty"] as const).map((stock) => (
                <button
                  key={stock}
                  type="button"
                  aria-pressed={filters.stock === stock}
                  className={filterChipClass(filters.stock === stock)}
                  onClick={() => setFilters({ stock: filters.stock === stock ? null : stock })}
                >
                  {t(`stock.${stock}`)}
                </button>
              ))}
            </div>
          )}
          <ActiveWineFilters
            wines={wines}
            shops={shops}
            filters={filters}
            fixedStock={inCellar}
            quickChips={!inCellar}
            onChange={(next) => setFilters(next)}
          />
        </div>
      </PageHeader>

      <main className={cn(PAGE_WIDTH, PAGE_X, "flex flex-1 flex-col gap-2 pt-2 pb-10")}>
        {error ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm">
            <p className="font-medium text-destructive">{t("loadFailed")}</p>
            <p className="text-muted-foreground">{errorMessage(error)}</p>
          </div>
        ) : isPending ? (
          <Spinner className="mx-auto my-16 size-6 text-muted-foreground" />
        ) : shown.length === 0 ? (
          <EmptyList
            kind={
              filterCount > 0 || filters.text
                ? "noMatch"
                : wines.length === 0
                  ? "collection"
                  : "cellar"
            }
            onClear={() =>
              setFilters({ ...NO_WINE_FILTERS, text: "", stock: inCellar ? "inCellar" : null })
            }
          />
        ) : (
          <>
            <div className="flex min-h-11 items-center justify-between gap-3 text-sm text-muted-foreground">
              <p aria-live="polite" className="tabular-nums">
                {[t("wines", { count: shown.length }), t("bottles", { count: bottles })].join(" · ")}
              </p>
              <WineSortMenu
                sort={filters.sort}
                onChange={(sort) => setFilters({ sort }, { replace: true })}
              />
            </div>
            <ul className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-2 2xl:grid-cols-3">
              {shown.map((wine) => (
                <WineRow
                  key={wine.id}
                  wine={wine}
                  shops={shops}
                  filters={filters}
                  href={hrefOf(filters, wine.id)}
                  judgment={
                    wine.judgment === "unrated" || filters.judgments.length === 1 ? null : label("wineJudgment", wine.judgment)
                  }
                  onTakeOut={() => takeOut.start(wine)}
                />
              ))}
            </ul>
          </>
        )}
      </main>

      <WineFilterSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        wines={wines}
        shops={shops}
        filters={filters}
        fixedStock={inCellar}
        onApply={(next) => setFilters(next)}
      />
      <WineDetailSheet
        wine={open}
        wines={wines}
        shops={shops}
        onClose={() => router.replace(hrefOf(filters), { scroll: false })}
        onOpenWine={(id) => router.replace(hrefOf(filters, id), { scroll: false })}
      />
      {takeOut.sheet}
    </>
  );
}

function WineRow({
  wine,
  shops,
  filters,
  href,
  judgment,
  onTakeOut,
}: {
  wine: Wine;
  shops: WineShop[];
  filters: WineFilters;
  href: string;
  judgment: string | null;
  onTakeOut: () => void;
}) {
  const { t } = useTranslation("wine");
  const language = useUiLanguage();
  const vintageLabel = useVintageLabel();
  const count = cellarCount(wine);
  const bought = lastPurchase(wine, filters.shops);
  const shop = shops.find(({ id }) => id === bought?.shopId);
  const price =
    bought?.pricePerBottle == null
      ? null
      : formatNumber(bought.pricePerBottle, language, PRICE_FORMAT);
  // With Bottles: which ones. Without: where to buy it again.
  const meta =
    count > 0 && filters.shops.length === 0
      ? cellarVintages(wine)
          .map((row) => `${vintageLabel(row.vintage)} ${t("times", { count: row.count })}`)
          .join(", ")
      : [shop?.name, price].filter(Boolean).join(" · ") ||
        wine.notes.find((note) => note.place)?.place ||
        wine.region;

  return (
    <li
      className={cn(
        "flex items-center gap-2 rounded-2xl bg-card pr-2 shadow-card",
        wine.judgment === "notForUs" && "opacity-65",
      )}
    >
      <Link
        href={href}
        scroll={false}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-2.5 pl-2.5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <WineImage wine={wine} className="w-14 rounded-lg" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] leading-5 font-semibold">{wine.producer}</span>
          {wine.name || wine.appellation ? (
            <span className="truncate text-sm text-muted-foreground">
              {wine.name ?? wine.appellation}
            </span>
          ) : null}
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
            <StyleDot style={wine.style} />
            <span className="truncate">{[judgment, meta].filter(Boolean).join(" · ")}</span>
          </span>
        </span>
      </Link>
      {count > 0 ? (
        <button
          type="button"
          onClick={onTakeOut}
          aria-label={t("takeOut.from", { name: wineTitle(wine), count })}
          className="flex h-14 min-w-[4.5rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border bg-background px-2 transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <span className="text-lg leading-5 font-semibold tabular-nums">{count}</span>
          <span className="text-[11px] leading-4 text-muted-foreground">{t("takeOut.action")}</span>
        </button>
      ) : filters.stock === "empty" ? null : (
        <span className="shrink-0 px-2 text-xs text-muted-foreground">{t("stock.empty")}</span>
      )}
    </li>
  );
}

function EmptyList({
  kind,
  onClear,
}: {
  kind: "collection" | "cellar" | "noMatch";
  onClear: () => void;
}) {
  const { t } = useTranslation("wine");

  return (
    <div className="mt-2 flex flex-col items-center gap-4 rounded-3xl bg-secondary px-6 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
        <WineIcon aria-hidden="true" className="size-7" />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <h2 className="font-heading text-xl font-semibold">{t(`empty.${kind}Title`)}</h2>
        <p className="text-sm text-pretty text-muted-foreground">{t(`empty.${kind}Body`)}</p>
      </div>
      {kind === "noMatch" ? (
        <Button size="touch" variant="outline" onClick={onClear}>
          {t("empty.clearFilters", { ns: "library" })}
        </Button>
      ) : (
        <Link href="/wine/add" className={buttonVariants({ size: "touch" })}>
          <PlusIcon data-icon="inline-start" aria-hidden="true" />
          {t("add")}
        </Link>
      )}
    </div>
  );
}
