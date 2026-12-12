"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IngredientSearchDocument } from "@/graphql/generated/graphql";
import { graphqlClient } from "@/lib/graphql-client";

import type { IngredientChoice } from "./recipe-content-model";

type StoredMapping = { id: number; label: string } | null;

/**
 * Shows which Ingredient each Recipe ingredient line maps to and lets a
 * Household member clear it or pick another. A choice applies to that line
 * only; it never changes the shared Ingredient catalog.
 */
export function IngredientMappingPanel({
  lines,
  stored,
  choices,
  onChoose,
}: {
  lines: string[];
  /** The stored mapping per original line. */
  stored: Map<string, StoredMapping>;
  choices: Record<string, IngredientChoice>;
  onChoose: (line: string, choice: IngredientChoice | null) => void;
}) {
  const [picking, setPicking] = useState<string | null>(null);
  const current = (line: string): StoredMapping => {
    const choice = choices[line];

    if (choice) {
      return choice.id === null ? null : { id: choice.id, label: choice.label ?? "" };
    }

    return stored.get(line) ?? null;
  };
  const mapped = lines.filter((line) => current(line)).length;

  return (
    <details className="rounded-2xl bg-secondary/70 px-4 py-3 text-sm">
      <summary className="min-h-9 cursor-pointer content-center font-medium text-secondary-foreground">
        Ingredient mapping ({mapped} of {lines.length} lines)
      </summary>
      <ul className="mt-3 flex flex-col gap-2">
        {lines.map((line) => {
          const mapping = current(line);
          const known = stored.has(line) || line in choices;

          return (
            <li key={line} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 truncate" title={line}>
                  {line}
                </span>
                {mapping ? (
                  <Badge variant="secondary">{mapping.label}</Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {known ? "No Ingredient" : "Mapped on save"}
                  </span>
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
