"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { IngredientSearchDocument } from "@/graphql/generated/graphql";
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";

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
    () => unmapped > 0 || (typeof window !== "undefined" && window.location.hash === HASH),
  );
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (window.location.hash === HASH) {
      ref.current?.scrollIntoView({ block: "start" });
    }
  }, []);

  const ordered = [
    ...lines.filter(isUnmapped),
    ...lines.filter((line) => !isUnmapped(line)),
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
        result.mapped > 0 ? `Mapped ${result.mapped} line${result.mapped === 1 ? "" : "s"}.` : null,
        result.suggestions.length > 0
          ? `Check ${result.suggestions.length} suggestion${result.suggestions.length === 1 ? "" : "s"}.`
          : null,
      ].filter(Boolean);
      setSuggestNote({
        text: parts.length > 0 ? parts.join(" ") : "No Ingredient found for the unmapped lines.",
        error: false,
      });
    } catch (error) {
      setSuggestNote({ text: graphqlErrorMessage(error) ?? "The suggestions did not load. Try again.", error: true });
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
      className="scroll-mt-4 rounded-2xl bg-secondary/70 px-4 py-3 text-sm"
    >
      <summary className="min-h-9 cursor-pointer content-center font-medium text-secondary-foreground">
        Ingredient mapping ({mapped} of {lines.length} lines
        {unmapped > 0 ? `, ${unmapped} not mapped` : ""})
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
            Suggest Ingredients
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
      <ul className="mt-3 flex flex-col gap-2">
        {ordered.map((line) => {
          const mapping = current(line);
          const known = isKnown(line);
          const suggestion = suggestionFor(line);

          return (
            <li key={line} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 truncate" title={line}>
                  {line}
                </span>
                {mapping ? (
                  <Badge variant="secondary">{mapping.label}</Badge>
                ) : known ? (
                  <Badge variant="outline" className="border-primary/40 text-primary">
                    Not mapped
                  </Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">Mapped on save</span>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setPicking(picking === line ? null : line)}
                >
                  Change
                </Button>
                {mapping ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => onChoose(line, { id: null, label: null })}
                  >
                    Clear
                  </Button>
                ) : null}
              </div>
              {suggestion ? (
                <div className="flex flex-wrap items-center gap-2 pl-2">
                  <span className="text-xs text-muted-foreground">Suggested:</span>
                  <Badge variant="outline">{suggestion.label}?</Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      onChoose(line, { id: suggestion.id, label: suggestion.label });
                      dismiss(line);
                    }}
                  >
                    Use
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      onChoose(line, { id: null, label: null });
                      dismiss(line);
                    }}
                  >
                    Reject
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
    </details>
  );
}

function IngredientPicker({
  onPick,
}: {
  onPick: (choice: IngredientChoice) => void;
}) {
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
        placeholder="Search Ingredients (German or English)"
        aria-label="Search Ingredients"
        onChange={(event) => setText(event.target.value)}
      />
      {query && data && data.ingredientSearch.length === 0 && !isFetching ? (
        <p className="text-xs text-muted-foreground">No matching Ingredient.</p>
      ) : null}
      <ul className="flex flex-wrap gap-1">
        {(data?.ingredientSearch ?? []).map((ingredient) => (
          <li key={ingredient.id}>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => onPick({ id: ingredient.id, label: ingredient.label })}
            >
              {ingredient.label}
              {ingredient.labelDe !== ingredient.label
                ? ` / ${ingredient.labelDe}`
                : ""}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
