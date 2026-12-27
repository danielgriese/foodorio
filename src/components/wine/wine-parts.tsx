"use client";

import { WineIcon } from "lucide-react";
import Image from "next/image";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useEnumLabel } from "@/i18n/enum-labels";
import { useUiLanguage } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { WINE_JUDGMENTS, type WineJudgment, type WineStyle, wineTitle } from "@/wines/wine-model";

import { FacetChip } from "../library/filter-panel";
import type { Wine } from "./wine-state";

const STYLE_DOT: Record<WineStyle, string> = {
  red: "bg-[oklch(0.4_0.15_15)]",
  white: "bg-[oklch(0.9_0.09_100)]",
  rose: "bg-[oklch(0.8_0.1_15)]",
  sparkling: "bg-[oklch(0.94_0.05_90)]",
  sweet: "bg-[oklch(0.76_0.14_75)]",
  fortified: "bg-[oklch(0.35_0.09_35)]",
  orange: "bg-[oklch(0.72_0.15_55)]",
};

export function StyleDot({ style }: { style: WineStyle | null | undefined }) {
  return style ? (
    <span
      aria-hidden="true"
      className={cn("size-2 shrink-0 rounded-full ring-1 ring-black/15", STYLE_DOT[style])}
    />
  ) : null;
}

/** The front label, or a quiet bottle glyph for a Wine without a photo. */
export function WineImage({
  wine,
  large = false,
  className,
}: {
  wine: Pick<Wine, "producer" | "name" | "imageUrl" | "largeImageUrl">;
  large?: boolean;
  className?: string;
}) {
  const src = large ? wine.largeImageUrl : wine.imageUrl;

  return (
    <span
      className={cn(
        "relative flex aspect-[3/4] shrink-0 items-center justify-center overflow-hidden bg-secondary text-muted-foreground shadow-card ring-1 ring-black/5",
        className,
      )}
    >
      {src ? (
        // Media already has resized variants, so Next image optimization is skipped.
        <Image
          src={src}
          alt={large ? wineTitle(wine) : ""}
          fill
          unoptimized
          sizes={large ? "8rem" : "3rem"}
          className="object-cover"
        />
      ) : (
        <WineIcon aria-hidden="true" strokeWidth={1.25} className="size-1/2" />
      )}
    </span>
  );
}

/** The quiet marker of a value that Foodorio inferred or looked up. */
export function EstimateMark() {
  const { t } = useTranslation("wine");

  return <span className="ml-1.5 text-xs text-muted-foreground italic">{t("estimate")}</span>;
}

/** Sets the Wine judgment. Pressing the active one makes the Wine Unrated. */
export function JudgmentControl({
  value,
  onChange,
  disabled,
}: {
  value: WineJudgment;
  onChange: (judgment: WineJudgment) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation("wine");
  const label = useEnumLabel();

  return (
    <div role="group" aria-label={t("judgment")} className="flex flex-wrap gap-2">
      {WINE_JUDGMENTS.filter((judgment) => judgment !== "unrated").map((judgment) => (
        <FacetChip
          key={judgment}
          label={label("wineJudgment", judgment)}
          selected={value === judgment}
          disabled={disabled}
          onClick={() => onChange(value === judgment ? "unrated" : judgment)}
        />
      ))}
    </div>
  );
}

/** The name of a country code in the interface language. */
export function useCountryName() {
  const language = useUiLanguage();
  const names = useMemo(() => new Intl.DisplayNames([language], { type: "region" }), [language]);

  return useCallback((code: string) => names.of(code) ?? code, [names]);
}

/** A vintage, or the words for a Bottle without one. */
export function useVintageLabel() {
  const { t } = useTranslation("wine");

  return useCallback(
    (vintage: number | null | undefined) => (vintage ? String(vintage) : t("noVintage")),
    [t],
  );
}

export const PRICE_FORMAT: Intl.NumberFormatOptions = { style: "currency", currency: "EUR" };

export function FormField({
  label,
  hint,
  children,
}: {
  label: React.ReactNode;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">
      <span>
        {label}
        {hint ? <span className="ml-1.5 font-normal text-muted-foreground">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  return children ? (
    <p role="alert" className="text-sm font-medium text-destructive">
      {children}
    </p>
  ) : null;
}
