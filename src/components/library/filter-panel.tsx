"use client";

import {
  BookmarkIcon,
  CalendarDaysIcon,
  ChefHatIcon,
  CircleMinusIcon,
  CirclePlusIcon,
  ClockIcon,
  GaugeIcon,
  GlobeIcon,
  ImageIcon,
  LeafIcon,
  type LucideIcon,
  TagIcon,
  UtensilsIcon,
  XIcon,
} from "lucide-react";
import { useId, useState } from "react";

import type {
  RecipeLibraryFacetsFieldsFragment,
  RecipeTotalTimeRange,
} from "@/graphql/generated/graphql";
import { cn } from "@/lib/utils";

import {
  type LibraryState,
  type ListFilterKey,
  TIME_LABELS,
  toggleValue,
  VIEW_LABELS,
  VIEW_ORDER,
} from "./library-state";

type FacetOption = { value: string; label: string; count: number };

export function FacetChip({
  label,
  count,
  selected,
  onClick,
  disabled,
  tone = "default",
}: {
  label: string;
  count?: number;
  selected: boolean;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "exclude";
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled && !selected}
      onClick={onClick}
      className={cn(
        "flex h-10 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3.5 text-sm font-medium transition-colors",
        "hover:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        "disabled:cursor-not-allowed disabled:opacity-40",
        selected &&
          (tone === "exclude"
            ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15"
            : "border-foreground bg-foreground text-background hover:bg-foreground/90"),
      )}
    >
      {label}
      {count !== undefined ? (
        <span
          className={cn(
            "text-xs tabular-nums",
            selected ? "opacity-70" : "text-muted-foreground",
          )}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}

function Section({
  title,
  icon: Icon,
  children,
  hint,
}: {
  title: string;
  icon: LucideIcon;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <section className="flex flex-col gap-3 border-b py-5 last:border-b-0">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold">
          <Icon aria-hidden="true" className="size-[18px] text-muted-foreground" />
          {title}
        </h3>
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

function ChipGroup({
  options,
  selected,
  onToggle,
  collapsedCount,
}: {
  options: FacetOption[];
  selected: string[];
  onToggle: (value: string) => void;
  /** Show only this many options until "Show all" is pressed. */
  collapsedCount?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible =
    collapsedCount && !expanded
      ? options.filter(
          (option, index) => index < collapsedCount || selected.includes(option.value),
        )
      : options;

  return (
    <div className="flex flex-wrap gap-2">
      {visible.map((option) => (
        <FacetChip
          key={option.value}
          label={option.label}
          count={option.count}
          selected={selected.includes(option.value)}
          disabled={option.count === 0}
          onClick={() => onToggle(option.value)}
        />
      ))}
      {collapsedCount && options.length > collapsedCount ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="h-10 rounded-full px-3 text-sm font-medium text-primary hover:underline"
        >
          {expanded ? "Show fewer" : `Show all ${options.length}`}
        </button>
      ) : null}
    </div>
  );
}

/**
 * Ingredient include or exclude: pick a catalog Ingredient used in the
 * Household, or press Enter to use the typed text as a free-text match.
 */
function IngredientPicker({
  label,
  placeholder,
  tone,
  selected,
  suggestions,
  onAdd,
  onRemove,
}: {
  label: string;
  placeholder: string;
  tone: "include" | "exclude";
  selected: string[];
  suggestions: FacetOption[];
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const term = text.trim().toLowerCase();
  const matches = suggestions
    .filter(
      (option) =>
        !selected.includes(option.value) &&
        (!term || option.label.toLowerCase().includes(term)),
    )
    .slice(0, term ? 8 : tone === "include" ? 6 : 0);
  const labelOf = (value: string) =>
    suggestions.find((option) => option.value === value)?.label ?? value;
  const add = (value: string) => {
    const typed = value.trim().toLowerCase();
    const exact = suggestions.find((option) => option.label.toLowerCase() === typed);

    if (typed) {
      onAdd(exact ? exact.value : typed);
    }
    setText("");
  };
  const Icon = tone === "include" ? CirclePlusIcon : CircleMinusIcon;

  return (
    <div className="flex flex-col gap-2.5">
      <label htmlFor={id} className="flex items-center gap-1.5 text-sm font-medium">
        <Icon
          aria-hidden="true"
          className={cn("size-4", tone === "include" ? "text-success" : "text-destructive")}
        />
        {label}
      </label>
      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {selected.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onRemove(value)}
              aria-label={`Remove ${labelOf(value)}`}
              className={cn(
                "flex h-9 items-center gap-1 rounded-full pr-2 pl-3 text-sm font-medium",
                tone === "include"
                  ? "bg-success/15 text-success"
                  : "bg-destructive/10 text-destructive",
              )}
            >
              {labelOf(value)}
              <XIcon aria-hidden="true" className="size-4" />
            </button>
          ))}
        </div>
      ) : null}
      <input
        id={id}
        type="text"
        value={text}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            add(text);
          }
        }}
        className="h-11 rounded-xl border bg-card px-3.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
      />
      {matches.length > 0 ? (
        <div className="flex flex-wrap gap-1.5" aria-label={`${label} suggestions`}>
          {matches.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                onAdd(option.value);
                setText("");
              }}
              className="flex h-9 items-center gap-1 rounded-full bg-muted px-3 text-sm text-foreground/80 hover:bg-accent"
            >
              {option.label}
              <span className="text-xs text-muted-foreground tabular-nums">{option.count}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Every Recipe-library filter as one panel. Facets without data in the
 * library are hidden; options with no result under the other filters are
 * disabled.
 */
export function FilterPanel({
  state,
  facets,
  onChange,
}: {
  state: LibraryState;
  facets: RecipeLibraryFacetsFieldsFragment | undefined;
  onChange: (next: Partial<LibraryState>) => void;
}) {
  if (!facets) {
    return null;
  }

  const toggle = (key: ListFilterKey) => (value: string) =>
    onChange({ [key]: toggleValue(state[key], value) });
  const list = (
    key: ListFilterKey,
    title: string,
    icon: LucideIcon,
    options: FacetOption[],
    collapsedCount?: number,
  ) =>
    options.length > 0 ? (
      <Section title={title} icon={icon}>
        <ChipGroup
          options={options}
          selected={state[key]}
          onToggle={toggle(key)}
          collapsedCount={collapsedCount}
        />
      </Section>
    ) : null;
  const viewCounts = new Map(facets.views.map((option) => [option.value, option.count]));

  return (
    <div className="flex flex-col">
      <Section title="Show" icon={BookmarkIcon}>
        <div className="flex flex-wrap gap-2">
          {VIEW_ORDER.map((view) => (
            <FacetChip
              key={view}
              label={VIEW_LABELS[view]}
              count={viewCounts.get(
                {
                  TRY: "try",
                  ALL: "all",
                  FAVORITES: "favorites",
                  COOKED_RECENTLY: "cookedRecently",
                  DISCARDED: "discarded",
                }[view],
              )}
              selected={state.view === view}
              onClick={() => onChange({ view })}
            />
          ))}
        </div>
      </Section>

      {facets.ingredients.length > 0 ? (
        <Section title="Ingredients" icon={UtensilsIcon}>
          <div className="flex flex-col gap-5">
            <IngredientPicker
              label="Must include"
              placeholder="e.g. chicken"
              tone="include"
              selected={state.includeIngredients}
              suggestions={facets.ingredients}
              onAdd={(value) =>
                onChange({
                  includeIngredients: [...new Set([...state.includeIngredients, value])],
                  excludeIngredients: state.excludeIngredients.filter((item) => item !== value),
                })
              }
              onRemove={(value) =>
                onChange({ includeIngredients: state.includeIngredients.filter((item) => item !== value) })
              }
            />
            <IngredientPicker
              label="Leave out"
              placeholder="e.g. nuts"
              tone="exclude"
              selected={state.excludeIngredients}
              suggestions={facets.ingredients}
              onAdd={(value) =>
                onChange({
                  excludeIngredients: [...new Set([...state.excludeIngredients, value])],
                  includeIngredients: state.includeIngredients.filter((item) => item !== value),
                })
              }
              onRemove={(value) =>
                onChange({ excludeIngredients: state.excludeIngredients.filter((item) => item !== value) })
              }
            />
          </div>
        </Section>
      ) : null}

      {facets.totalTimes.length > 0 ? (
        <Section title="Total time" icon={ClockIcon}>
          <div className="flex flex-wrap gap-2">
            {facets.totalTimes.map((option) => {
              const value = option.value.toUpperCase() as RecipeTotalTimeRange;

              return (
                <FacetChip
                  key={value}
                  label={TIME_LABELS[value]}
                  count={option.count}
                  selected={state.totalTime === value}
                  disabled={option.count === 0}
                  onClick={() =>
                    onChange({ totalTime: state.totalTime === value ? null : value })
                  }
                />
              );
            })}
          </div>
        </Section>
      ) : null}

      {list("courses", "Course", ChefHatIcon, facets.courses, 10)}
      {list("occasions", "Occasion", CalendarDaysIcon, facets.occasions)}
      {list("dishTypes", "Dish type", UtensilsIcon, facets.dishTypes)}
      {list("diets", "Diet", LeafIcon, facets.diets)}
      {list("cuisines", "Cuisine", GlobeIcon, facets.cuisines, 10)}
      {list("difficulties", "Difficulty", GaugeIcon, facets.difficulties)}
      {list("sources", "Source", BookmarkIcon, facets.sources, 8)}
      {list("tags", "Tags", TagIcon, facets.tags, 12)}

      {facets.withImage > 0 || state.hasImage ? (
        <Section title="Photo" icon={ImageIcon}>
          <div className="flex flex-wrap gap-2">
            <FacetChip
              label="Only Recipes with a photo"
              count={facets.withImage}
              selected={state.hasImage}
              onClick={() => onChange({ hasImage: !state.hasImage })}
            />
          </div>
        </Section>
      ) : null}
    </div>
  );
}
