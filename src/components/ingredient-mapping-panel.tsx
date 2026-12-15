"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { IngredientSearchDocument } from "@/graphql/generated/graphql";
import { useUiLanguage } from "@/i18n/format";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";

import type { IngredientChoice } from "./recipe-content-model";

const HASH = "#ingredient-mapping";

type StoredMapping = { id: number; label: string } | null;

/** The answer of "Suggest Ingredients" (see src/ingredients/ingredient-suggestions.ts). */
export type IngredientSuggestionsResult = {
  mapped: number;
  suggestions: { original: string; ingredient: { id: number; label: string } }[];
};

/**
 * Shows which Ingredient each Recipe ingredient line maps to and lets a
 * Household member clear it or pick another. A choice applies to that line
 * only; it never changes the shared Ingredient catalog.
 *
 * With `suggest`, "Suggest Ingredients" asks the model for the unmapped
 * lines. Confident picks are saved by the server at once; unsure picks show
 * here as suggestions that the member uses or rejects.
 */
export function IngredientMappingPanel({
  lines,
  stored,
  choices,
  onChoose,
  suggest,
}: {
  lines: string[];
  /** The stored mapping per original line. */
  stored: Map<string, StoredMapping>;
  choices: Record<string, IngredientChoice>;
  onChoose: (line: string, choice: IngredientChoice | null) => void;
  suggest?: () => Promise<IngredientSuggestionsResult>;
}) {
  const { t } = useTranslation("recipe");
  const { errorMessage } = useServerMessage();
  const [picking, setPicking] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<Record<string, { id: number; label: string }>>({});
  const [suggesting, setSuggesting] = useState(false);
  const [suggestNote, setSuggestNote] = useState<{ text: string; error: boolean } | null>(null);
  const current = (line: string): StoredMapping => {
    const choice = choices[line];

    if (choice) {
      return choice.id === null ? null : { id: choice.id, label: choice.label ?? "" };
    }

    return stored.get(line) ?? null;
  };
  const mapped = lines.filter((line) => current(line)).length;
  const isKnown = (line: string) => stored.has(line) || line in choices;
  // A line is "not mapped" once the system or the member has decided it has
  // no Ingredient. New or edited lines are mapped on save, so they do not count.
  const isUnmapped = (line: string) => isKnown(line) && !current(line);
  const unmapped = lines.filter(isUnmapped).length;
  const [open, setOpen] = useState(
    () => typeof window !== "undefined" && window.location.hash === HASH,
  );
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (window.location.hash === HASH) {
      ref.current?.scrollIntoView({ block: "start" });
    }
  }, []);

  const [showAll, setShowAll] = useState(false);
  const ordered = [
    ...lines.filter(isUnmapped),
    ...(showAll || !unmapped ? lines.filter((line) => !isUnmapped(line)) : []),
  ];
  const suggestionFor = (line: string) =>
    line in choices || stored.get(line) ? undefined : suggested[line];
  const dismiss = (line: string) =>
    setSuggested((current) => {
      const { [line]: _removed, ...rest } = current;
      void _removed;
      return rest;
    });
  const runSuggest = async () => {
    if (!suggest) {
      return;
    }

    setSuggesting(true);
    setSuggestNote(null);

    try {
      const result = await suggest();
      setSuggested(
        Object.fromEntries(
          result.suggestions.map(({ original, ingredient }) => [original, ingredient]),
        ),
      );
      const parts = [
        result.mapped > 0 ? t("mapping.mappedLines", { count: result.mapped }) : null,
        result.suggestions.length > 0
          ? t("mapping.checkSuggestions", { count: result.suggestions.length })
          : null,
      ].filter(Boolean);
      setSuggestNote({
        text: parts.length > 0 ? parts.join(" ") : t("mapping.nothingFound"),
        error: false,
      });
    } catch (error) {
      setSuggestNote({ text: errorMessage(error) ?? t("mapping.suggestFailed"), error: true });
    } finally {
      setSuggesting(false);
    }
  };

  return (
    <details
      ref={ref}
      id="ingredient-mapping"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="scroll-mt-24 rounded-xl bg-secondary/60 px-3 py-1.5 text-sm"
    >
      <summary className="min-h-11 cursor-pointer content-center font-medium text-secondary-foreground">
        {unmapped > 0
          ? t("mapping.summaryUnmapped", { mapped, total: lines.length, unmapped })
          : t("mapping.summary", { mapped, total: lines.length })}
      </summary>
      {suggest && (unmapped > 0 || Object.keys(suggested).length > 0) ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={suggesting}
            onClick={() => void runSuggest()}
          >
            {suggesting ? <Spinner data-icon="inline-start" /> : null}
            {t("mapping.suggest")}
          </Button>
          {suggestNote ? (
            <span
              className={suggestNote.error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
              role={suggestNote.error ? "alert" : "status"}
            >
              {suggestNote.text}
            </span>
          ) : null}
        </div>
      ) : null}
      <ul className="mt-3 flex flex-col divide-y">
        {ordered.map((line, index) => {
          const mapping = current(line);
          const known = isKnown(line);
          const suggestion = suggestionFor(line);

          return (
            <li key={index} className="flex flex-col gap-2 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-full font-medium [overflow-wrap:anywhere]" title={line}>
                  {line}
                </span>
                {mapping ? (
                  <Badge variant="secondary">{mapping.label}</Badge>
                ) : known ? (
                  <Badge variant="outline" className="border-primary/40 text-primary">
                    {t("mapping.notMapped")}
                  </Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">{t("mapping.mappedOnSave")}</span>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="touch"
                  onClick={() => setPicking(picking === line ? null : line)}
                >
                  {t("mapping.change")}
                </Button>
                {mapping ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="touch"
                    onClick={() => onChoose(line, { id: null, label: null })}
                  >
                    {t("mapping.clear")}
                  </Button>
                ) : null}
              </div>
              {suggestion ? (
                <div className="flex flex-wrap items-center gap-2 pl-2">
                  <span className="text-xs text-muted-foreground">{t("mapping.suggested")}</span>
                  <Badge variant="outline">{t("mapping.suggestion", { label: suggestion.label })}</Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="touch"
                    onClick={() => {
                      onChoose(line, { id: suggestion.id, label: suggestion.label });
                      dismiss(line);
                    }}
                  >
                    {t("mapping.use")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="touch"
                    onClick={() => {
                      onChoose(line, { id: null, label: null });
                      dismiss(line);
                    }}
                  >
                    {t("mapping.reject")}
                  </Button>
                </div>
              ) : null}
              {picking === line ? (
                <IngredientPicker
                  onPick={(choice) => {
                    onChoose(line, choice);
                    setPicking(null);
                  }}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      {unmapped > 0 && unmapped < lines.length ? (
        <Button type="button" size="touch" variant="ghost" onClick={() => setShowAll(!showAll)}>
          {showAll ? t("mapping.onlyMissing") : t("mapping.showAll")}
        </Button>
      ) : null}
    </details>
  );
}

function IngredientPicker({
  onPick,
}: {
  onPick: (choice: IngredientChoice) => void;
}) {
  const { t } = useTranslation("recipe");
  const language = useUiLanguage();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 200);
    return () => clearTimeout(timer);
  }, [text]);

  const { data, isFetching } = useQuery({
    queryKey: ["ingredient-search", query],
    queryFn: () =>
      graphqlClient.request({
        document: IngredientSearchDocument,
        variables: { query, limit: 6 },
      }),
    enabled: query.length > 0,
  });

  return (
    <div className="flex flex-col gap-1 pl-2">
      <Input
        autoFocus
        value={text}
        placeholder={t("mapping.searchPlaceholder")}
        aria-label={t("mapping.searchLabel")}
        onChange={(event) => setText(event.target.value)}
      />
      {query && data && data.ingredientSearch.length === 0 && !isFetching ? (
        <p className="text-xs text-muted-foreground">{t("mapping.noMatch")}</p>
      ) : null}
      <ul className="flex flex-wrap gap-1">
        {(data?.ingredientSearch ?? []).map((ingredient) => {
          // The label of the interface language first, the other language second.
          const [first, second] =
            language === "de"
              ? [ingredient.labelDe, ingredient.labelEn]
              : [ingredient.labelEn, ingredient.labelDe];

          return (
            <li key={ingredient.id}>
              <Button
                type="button"
                variant="outline"
                size="touch"
                onClick={() => onPick({ id: ingredient.id, label: ingredient.label })}
              >
                {second !== first ? t("mapping.twoLabels", { first, second }) : first}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
