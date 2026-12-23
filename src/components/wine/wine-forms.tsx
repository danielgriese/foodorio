"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type {
  WineInput,
  WineNoteInput,
  WinePurchaseInput,
} from "@/graphql/generated/graphql";
import { useEnumLabel } from "@/i18n/enum-labels";
import {
  normalizeWineText,
  WINE_COUNTRIES,
  WINE_LIMITS,
  WINE_STYLES,
  type WineEstimateField,
  type WineStyle,
} from "@/wines/wine-model";

import { localToday } from "../meal-plan";
import { EstimateMark, FormError, FormField, useCountryName } from "./wine-parts";
import type { WineShop } from "./wine-state";

const FIELD = "bg-card md:h-11";

/** A typed number; a comma is a decimal point. Null when empty, NaN when wrong. */
function typedNumber(text: string): number | null {
  const typed = text.trim().replace(",", ".");
  return typed ? Number(typed) : null;
}
const shown = (value: number | null | undefined) => (value == null ? "" : String(value));

// ---------------------------------------------------------------- the Wine

export type WineDraft = {
  producer: string;
  name: string;
  style: WineStyle | null;
  grapes: { name: string; share: string; grapeKey: string | null }[];
  region: string;
  country: string;
  appellation: string;
  estimates: WineEstimateField[];
};

export function toWineDraft(wine: {
  producer?: string | null;
  name?: string | null;
  style?: WineStyle | null;
  grapes?: { name: string; share?: number | null; grapeKey?: string | null }[];
  region?: string | null;
  country?: string | null;
  appellation?: string | null;
  estimates?: WineEstimateField[];
}): WineDraft {
  return {
    producer: wine.producer ?? "",
    name: wine.name ?? "",
    style: wine.style ?? null,
    grapes: (wine.grapes ?? []).map((grape) => ({
      name: grape.name,
      share: shown(grape.share),
      grapeKey: grape.grapeKey ?? null,
    })),
    region: wine.region ?? "",
    country: wine.country ?? "",
    appellation: wine.appellation ?? "",
    estimates: wine.estimates ?? [],
  };
}

export function toWineInput(draft: WineDraft): WineInput {
  return {
    ...draft,
    grapes: draft.grapes
      .filter((grape) => grape.name.trim())
      .map((grape) => ({ ...grape, share: typedNumber(grape.share) })),
  };
}

/**
 * The fields of a Wine, for the review of a Wine Capture and for "Edit". A
 * changed value is the member's own, so its Estimate marker goes away.
 */
export function WineFields({
  value,
  onChange,
  afterName,
}: {
  value: WineDraft;
  onChange: (next: WineDraft) => void;
  /** Shown under the producer and the name, for example the vintage. */
  afterName?: React.ReactNode;
}) {
  const { t } = useTranslation("wine");
  const label = useEnumLabel();
  const countryName = useCountryName();
  const set = (next: Partial<WineDraft>) =>
    onChange({
      ...value,
      ...next,
      estimates: value.estimates.filter((field) => !(field in next)),
    });
  const setGrape = (index: number, next: Partial<WineDraft["grapes"][number]>) =>
    set({ grapes: value.grapes.map((row, at) => (at === index ? { ...row, ...next } : row)) });
  const named = (field: WineEstimateField, text: string) => (
    <>
      {text}
      {value.estimates.includes(field) ? <EstimateMark /> : null}
    </>
  );
  const countries = [...WINE_COUNTRIES]
    .map((code) => ({ code, name: countryName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-2xl bg-accent/60 p-4">
        <FormField label={t("fields.producer")}>
          <Input
            className={FIELD}
            value={value.producer}
            maxLength={WINE_LIMITS.text}
            onChange={(event) => set({ producer: event.target.value })}
          />
        </FormField>
        <FormField label={t("fields.name")} hint={t("fields.nameHint")}>
          <Input
            className={FIELD}
            value={value.name}
            maxLength={WINE_LIMITS.text}
            onChange={(event) => set({ name: event.target.value })}
          />
        </FormField>
      </div>
      {afterName}
      <FormField label={named("style", t("fields.style"))}>
        <NativeSelect
          className="w-full [&_select]:md:h-11"
          value={value.style ?? ""}
          onChange={(event) => set({ style: (event.target.value || null) as WineStyle | null })}
        >
          <NativeSelectOption value="">{t("unknown")}</NativeSelectOption>
          {WINE_STYLES.map((style) => (
            <NativeSelectOption key={style} value={style}>
              {label("wineStyle", style)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">{named("grapes", t("fields.grapes"))}</legend>
        {value.grapes.map((grape, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              className={FIELD}
              aria-label={t("fields.grape")}
              value={grape.name}
              maxLength={WINE_LIMITS.text}
              onChange={(event) =>
                setGrape(index, { name: event.target.value, grapeKey: null })
              }
            />
            <span className="relative w-20 shrink-0">
              <Input
                className={`${FIELD} pr-6`}
                aria-label={t("fields.share")}
                inputMode="decimal"
                value={grape.share}
                onChange={(event) => setGrape(index, { share: event.target.value })}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground"
              >
                %
              </span>
            </span>
            <Button
              variant="ghost"
              size="icon-touch"
              aria-label={t("fields.removeGrape", { name: grape.name })}
              onClick={() => set({ grapes: value.grapes.filter((_, at) => at !== index) })}
            >
              <XIcon aria-hidden="true" />
            </Button>
          </div>
        ))}
        {value.grapes.length < WINE_LIMITS.grapes ? (
          <Button
            variant="ghost"
            size="touch"
            className="-ml-3 self-start text-primary"
            onClick={() =>
              set({ grapes: [...value.grapes, { name: "", share: "", grapeKey: null }] })
            }
          >
            <PlusIcon data-icon="inline-start" aria-hidden="true" />
            {t("fields.addGrape")}
          </Button>
        ) : null}
      </fieldset>
      <FormField label={named("region", t("fields.region"))}>
        <Input
          className={FIELD}
          value={value.region}
          maxLength={WINE_LIMITS.text}
          onChange={(event) => set({ region: event.target.value })}
        />
      </FormField>
      <FormField label={named("appellation", t("fields.appellation"))}>
        <Input
          className={FIELD}
          value={value.appellation}
          maxLength={WINE_LIMITS.text}
          onChange={(event) => set({ appellation: event.target.value })}
        />
      </FormField>
      <FormField label={named("country", t("fields.country"))}>
        <NativeSelect
          className="w-full [&_select]:md:h-11"
          value={value.country}
          onChange={(event) => set({ country: event.target.value })}
        >
          <NativeSelectOption value="">{t("unknown")}</NativeSelectOption>
          {countries.map(({ code, name }) => (
            <NativeSelectOption key={code} value={code}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
    </div>
  );
}

export function VintageField({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const { t } = useTranslation("wine");

  return (
    <FormField label={t("fields.vintage")}>
      <Input
        className={FIELD}
        inputMode="numeric"
        maxLength={4}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
      />
    </FormField>
  );
}

// ------------------------------------------------------- the Wine purchase

export function WinePurchaseForm({
  initial,
  shops,
  submitLabel,
  busy,
  error,
  onSubmit,
}: {
  initial: Partial<WinePurchaseInput>;
  shops: WineShop[];
  submitLabel: string;
  busy: boolean;
  error?: string | null;
  onSubmit: (purchase: WinePurchaseInput) => void;
}) {
  const { t } = useTranslation("wine");
  const [count, setCount] = useState(shown(initial.count ?? 1));
  const [vintage, setVintage] = useState(shown(initial.vintage));
  const [shopName, setShopName] = useState(initial.shopName ?? "");
  const [price, setPrice] = useState(shown(initial.pricePerBottle));
  const [date, setDate] = useState(
    initial.purchasedOn === undefined ? localToday() : (initial.purchasedOn ?? ""),
  );
  const typedShop = normalizeWineText(shopName);
  const known = shops.some((shop) => normalizeWineText(shop.name) === typedShop);
  const suggestions = known
    ? []
    : shops.filter((shop) => normalizeWineText(shop.name).includes(typedShop)).slice(0, 5);
  const priceValue = typedNumber(price);
  const valid = Number(count) >= 1 && !Number.isNaN(priceValue);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({
          count: Number(count),
          vintage: typedNumber(vintage),
          shopName: shopName.trim() || null,
          pricePerBottle: priceValue,
          purchasedOn: date || null,
        });
      }}
    >
      <div className="flex gap-3">
        <FormField label={t("purchase.count")}>
          <Input
            className={FIELD}
            inputMode="numeric"
            maxLength={3}
            value={count}
            onChange={(event) => setCount(event.target.value.replace(/\D/g, ""))}
          />
        </FormField>
        <VintageField value={vintage} onChange={setVintage} />
      </div>
      <div className="flex flex-col gap-2">
        <FormField label={t("purchase.shop")} hint={t("optional")}>
          <Input
            className={FIELD}
            value={shopName}
            maxLength={WINE_LIMITS.text}
            autoComplete="off"
            onChange={(event) => setShopName(event.target.value)}
          />
        </FormField>
        {suggestions.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((shop) => (
              <button
                key={shop.id}
                type="button"
                onClick={() => setShopName(shop.name)}
                className="h-9 rounded-full bg-muted px-3 text-sm text-foreground/80 hover:bg-accent"
              >
                {shop.name}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex gap-3">
        <FormField label={t("purchase.price")}>
          <Input
            className={FIELD}
            inputMode="decimal"
            value={price}
            aria-invalid={Number.isNaN(priceValue) || undefined}
            onChange={(event) => setPrice(event.target.value)}
          />
        </FormField>
        <FormField label={t("date")}>
          <Input
            className={FIELD}
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </FormField>
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" size="xl" disabled={!valid || busy}>
        {submitLabel}
      </Button>
    </form>
  );
}

// ----------------------------------------------------------- the Wine note

export function WineNoteForm({
  initialVintage,
  needsText,
  submitLabel,
  busy,
  error,
  onSubmit,
}: {
  initialVintage?: number | null;
  /** A Wine note of its own needs a text or a place. */
  needsText: boolean;
  submitLabel: string;
  busy: boolean;
  error?: string | null;
  onSubmit: (note: WineNoteInput) => void;
}) {
  const { t } = useTranslation("wine");
  const [text, setText] = useState("");
  const [vintage, setVintage] = useState(shown(initialVintage));
  const [place, setPlace] = useState("");
  const [date, setDate] = useState(localToday());

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({
          text: text.trim() || null,
          vintage: typedNumber(vintage),
          place: place.trim() || null,
          notedOn: date || null,
        });
      }}
    >
      <FormField label={t("note.text")}>
        <Textarea
          className="min-h-24 bg-card"
          value={text}
          maxLength={WINE_LIMITS.note}
          placeholder={t("note.placeholder")}
          onChange={(event) => setText(event.target.value)}
        />
      </FormField>
      <FormField label={t("note.place")} hint={t("note.placeHint")}>
        <Input
          className={FIELD}
          value={place}
          maxLength={WINE_LIMITS.text}
          onChange={(event) => setPlace(event.target.value)}
        />
      </FormField>
      <div className="flex gap-3">
        <VintageField value={vintage} onChange={setVintage} />
        <FormField label={t("date")}>
          <Input
            className={FIELD}
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </FormField>
      </div>
      <FormError>{error}</FormError>
      <Button
        type="submit"
        size="xl"
        disabled={busy || (needsText && !text.trim() && !place.trim())}
      >
        {submitLabel}
      </Button>
    </form>
  );
}
