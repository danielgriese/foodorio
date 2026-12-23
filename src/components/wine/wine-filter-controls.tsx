"use client";

import {
  ArrowUpDownIcon,
  BookmarkIcon,
  GlobeIcon,
  GrapeIcon,
  HeartIcon,
  type LucideIcon,
  MapPinIcon,
  StoreIcon,
  WineIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEnumLabel } from "@/i18n/enum-labels";

import { ChipGroup, FacetChip, type FacetOption, Section } from "../library/filter-panel";
import { FilterSheetBody, FilterSheetFrame } from "../library/filter-sheet";
import { toggleValue } from "../library/library-state";
import { useCountryName } from "./wine-parts";
import {
  activeWineFilterCount,
  cellarCount,
  filterWines,
  NO_WINE_FILTERS,
  type Wine,
  wineFacet,
  type WineFilters,
  type WineListKey,
  type WineShop,
  type WineSort,
} from "./wine-state";

const SECTIONS: { key: WineListKey; icon: LucideIcon; collapsed?: number }[] = [
  { key: "judgments", icon: HeartIcon },
  { key: "styles", icon: WineIcon },
  { key: "shops", icon: StoreIcon, collapsed: 8 },
  { key: "grapes", icon: GrapeIcon, collapsed: 10 },
  { key: "regions", icon: MapPinIcon, collapsed: 8 },
  { key: "countries", icon: GlobeIcon, collapsed: 8 },
];

type FilterProps = {
  wines: Wine[];
  shops: WineShop[];
  filters: WineFilters;
  /** The Cellar shows only Wines with Bottles, so it has no stock filter. */
  fixedStock: boolean;
};

/** The options of a filter, preset values in the interface language. */
function useWineFacet() {
  const label = useEnumLabel();
  const countryName = useCountryName();

  return (
    { wines, shops, filters }: Pick<FilterProps, "wines" | "shops" | "filters">,
    key: WineListKey,
  ): FacetOption[] =>
    wineFacet(wines, shops, filters, key).map((option) => ({
      ...option,
      label:
        key === "judgments"
          ? label("wineJudgment", option.value)
          : key === "styles"
            ? label("wineStyle", option.value)
            : key === "countries"
              ? countryName(option.value)
              : option.label,
    }));
}

/** The filter sheet of the Wine lists, in the frame of the Recipe filters. */
export function WineFilterSheet({
  open,
  onOpenChange,
  onApply,
  ...props
}: FilterProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (next: WineFilters) => void;
}) {
  return (
    <FilterSheetFrame open={open} onOpenChange={onOpenChange}>
      <WineFilterBody
        {...props}
        onClose={() => onOpenChange(false)}
        onApply={(next) => {
          onApply(next);
          onOpenChange(false);
        }}
      />
    </FilterSheetFrame>
  );
}

function WineFilterBody({
  wines,
  shops,
  filters,
  fixedStock,
  onClose,
  onApply,
}: FilterProps & { onClose: () => void; onApply: (next: WineFilters) => void }) {
  const { t } = useTranslation("wine");
  const facet = useWineFacet();
  const [draft, setDraft] = useState(filters);
  const cleared = { ...draft, ...NO_WINE_FILTERS, ...(fixedStock ? { stock: draft.stock } : {}) };
  const set = (next: Partial<WineFilters>) => setDraft((current) => ({ ...current, ...next }));
  const stockCount = (inCellar: boolean) =>
    filterWines(wines, { ...draft, stock: null }).filter(
      (wine) => cellarCount(wine) > 0 === inCellar,
    ).length;

  return (
    <FilterSheetBody
      description={t("filters.description")}
      canClear={activeWineFilterCount(draft) > activeWineFilterCount(cleared)}
      onClear={() => setDraft(cleared)}
      onClose={onClose}
      applyLabel={t("filters.show", { count: filterWines(wines, draft).length })}
      onApply={() => onApply(draft)}
    >
      {fixedStock ? null : (
        <Section title={t("filters.stock")} icon={BookmarkIcon}>
          <div className="flex flex-wrap gap-2">
            {(["inCellar", "empty"] as const).map((stock) => (
              <FacetChip
                key={stock}
                label={t(`stock.${stock}`)}
                count={stockCount(stock === "inCellar")}
                selected={draft.stock === stock}
                onClick={() => set({ stock: draft.stock === stock ? null : stock })}
              />
            ))}
          </div>
        </Section>
      )}
      {SECTIONS.map(({ key, icon, collapsed }) => {
        const options = facet({ wines, shops, filters: draft }, key);

        return options.length > 0 ? (
          <Section key={key} title={t(`filters.${key}`)} icon={icon}>
            <ChipGroup
              options={options}
              selected={draft[key]}
              onToggle={(value) => set({ [key]: toggleValue(draft[key], value) })}
              collapsedCount={collapsed}
            />
            {key === "judgments" ? (
              <div>
                <FacetChip
                  label={t("filters.hideNotForUs")}
                  selected={draft.hideNotForUs}
                  onClick={() => set({ hideNotForUs: !draft.hideNotForUs })}
                />
              </div>
            ) : null}
          </Section>
        ) : null;
      })}
    </FilterSheetBody>
  );
}

export const onlyFavorites = (filters: WineFilters) =>
  filters.judgments.length === 1 && filters.judgments[0] === "favorite";

/** Removable chips for every active filter, with "Clear all" at the end. */
export function ActiveWineFilters({
  wines,
  shops,
  filters,
  fixedStock,
  quickChips,
  onChange,
}: FilterProps & {
  /** The header already shows Favorites and the stock as quick filters. */
  quickChips: boolean;
  onChange: (next: Partial<WineFilters>) => void;
}) {
  const { t } = useTranslation("wine");
  const { t: tLibrary } = useTranslation("library");
  const facet = useWineFacet();
  const chips: { key: string; label: string; remove: Partial<WineFilters> }[] = [];

  if (filters.stock && !fixedStock && !quickChips) {
    chips.push({ key: "stock", label: t(`stock.${filters.stock}`), remove: { stock: null } });
  }
  for (const { key } of SECTIONS) {
    if (filters[key].length === 0) continue;
    if (quickChips && key === "judgments" && onlyFavorites(filters)) continue;
    const options = facet({ wines, shops, filters }, key);
    for (const value of filters[key] as string[]) {
      chips.push({
        key: `${key}:${value}`,
        label: options.find((option) => option.value === value)?.label ?? value,
        remove: { [key]: (filters[key] as string[]).filter((item) => item !== value) },
      });
    }
  }
  if (filters.hideNotForUs) {
    chips.push({ key: "hide", label: t("filters.hideNotForUs"), remove: { hideNotForUs: false } });
  }
  if (chips.length === 0) {
    return null;
  }

  return (
    <div
      className="scrollbar-none flex items-center gap-2 overflow-x-auto py-1"
      aria-label={tLibrary("chips.label")}
    >
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={() => onChange(chip.remove)}
          aria-label={tLibrary("chips.remove", { label: chip.label })}
          className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-accent pr-2 pl-3 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent/70"
        >
          {chip.label}
          <XIcon aria-hidden="true" className="size-4 opacity-70" />
        </button>
      ))}
      <button
        type="button"
        onClick={() =>
          onChange({ ...NO_WINE_FILTERS, ...(fixedStock ? { stock: filters.stock } : {}) })
        }
        className="h-9 shrink-0 rounded-full px-3 text-sm font-medium text-primary hover:underline"
      >
        {tLibrary("filters.clearAll")}
      </button>
    </div>
  );
}

export function WineSortMenu({
  sort,
  onChange,
}: {
  sort: WineSort;
  onChange: (sort: WineSort) => void;
}) {
  const { t } = useTranslation("wine");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="-mr-2 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          />
        }
      >
        <ArrowUpDownIcon aria-hidden="true" className="size-4" />
        {t(`sort.${sort}`)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuRadioGroup value={sort} onValueChange={(value) => onChange(value as WineSort)}>
          {(["recent", "producer"] as const).map((value) => (
            <DropdownMenuRadioItem key={value} value={value} className="min-h-11">
              {t(`sort.${value}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
