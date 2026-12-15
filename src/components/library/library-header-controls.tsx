"use client";

/**
 * The controls of the Recipe library header: the view switch, the folder
 * chip, the sort menu in the result line, and the shared filter chip style.
 */

import { ChevronDownIcon, FolderIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { RecipeLibrarySort, RecipeLibraryView } from "@/graphql/generated/graphql";
import { useEnumLabel } from "@/i18n/enum-labels";
import { useServerMessage } from "@/i18n/use-server-message";
import { cn } from "@/lib/utils";

import { type RecipeFolderOption, useCreateRecipeFolder } from "../folders/folder-data";
import { FolderNameForm } from "../folders/folder-name-form";
import { SORT_ORDER } from "./library-state";

/** One style for every filter toggle: card when off, accent tint when on. */
export function filterChipClass(active: boolean): string {
  return cn(
    "relative flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
    active
      ? "border-primary/45 bg-accent text-accent-foreground"
      : "border-border bg-card text-foreground hover:bg-secondary",
  );
}

/** The facet value of each view, as the search returns its counts. */
export const VIEW_FACET = {
  TRY: "try",
  ALL: "all",
  FAVORITES: "favorites",
  COOKED_RECENTLY: "cookedRecently",
  DISCARDED: "discarded",
} as const satisfies Record<RecipeLibraryView, string>;

/** The two main views; the others sit one level down. */
export const SECONDARY_VIEWS: RecipeLibraryView[] = ["FAVORITES", "COOKED_RECENTLY", "DISCARDED"];

/** The "Alle Rezepte" slot shows a secondary view when one is active. */
export function allSlotView(view: RecipeLibraryView): RecipeLibraryView {
  return view === "TRY" ? "ALL" : view;
}

/**
 * A two-part switch, Probierliste | Alle Rezepte. The chevron on
 * the second part opens Favoriten, Zuletzt gekocht and Verworfen.
 */
export function ViewSwitch({
  view,
  counts,
  onChange,
}: {
  view: RecipeLibraryView;
  counts: Map<string, number>;
  onChange: (view: RecipeLibraryView) => void;
}) {
  const { t } = useTranslation("library");
  const label = useEnumLabel();
  const slot = allSlotView(view);
  const segment = (active: boolean) =>
    cn(
      "flex h-8 shrink-0 items-center gap-1.5 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
      active ? "bg-foreground text-background" : "text-secondary-foreground hover:bg-accent",
    );

  return (
    <div
      role="group"
      aria-label={t("views.label")}
      className="flex shrink-0 items-center rounded-full bg-secondary p-0.5"
    >
      <button
        type="button"
        aria-pressed={view === "TRY"}
        onClick={() => onChange("TRY")}
        className={cn(segment(view === "TRY"), "rounded-full px-3 max-[375px]:px-2")}
      >
        {label("view", "TRY")}
        <span className="text-xs tabular-nums opacity-70 max-[375px]:sr-only">{counts.get("try")}</span>
      </button>
      <div className={cn("flex items-center rounded-full", view !== "TRY" && "bg-foreground")}>
        <button
          type="button"
          aria-pressed={view !== "TRY"}
          onClick={() => onChange(slot)}
          className={cn(segment(view !== "TRY"), "rounded-l-full pr-1.5 pl-3 max-[375px]:pl-2")}
        >
          {label("view", slot)}
          <span className="text-xs tabular-nums opacity-70 max-[375px]:sr-only">{counts.get(VIEW_FACET[slot])}</span>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                aria-label={t("views.label")}
                className={cn(segment(view !== "TRY"), "rounded-r-full pr-2 pl-0.5")}
              />
            }
          >
            <ChevronDownIcon aria-hidden="true" className="size-4 opacity-80" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60">
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t("views.label")}</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={view === "TRY" ? "" : view}
                onValueChange={(value) => onChange(value as RecipeLibraryView)}
              >
                {(["ALL", ...SECONDARY_VIEWS] as RecipeLibraryView[]).map((option) => (
                  <DropdownMenuRadioItem key={option} value={option} className="min-h-11">
                    <span className="flex-1">{label("view", option)}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {counts.get(VIEW_FACET[option])}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

/**
 * One chip for the Household's Recipe folders. It opens a menu with every
 * folder, A–Z with its Recipe count, and "New folder". The chip shows the
 * active folder's name; on phones an inactive chip shows only its icon.
 */
export function FolderMenu({
  folders,
  activeFolder,
  onChange,
}: {
  folders: RecipeFolderOption[] | undefined;
  activeFolder: number | null;
  onChange: (folder: number | null) => void;
}) {
  const { t } = useTranslation("library");
  const { errorMessage } = useServerMessage();
  const [creating, setCreating] = useState(false);
  const create = useCreateRecipeFolder();
  const active = folders?.find(({ id }) => id === activeFolder);

  if (creating) {
    return (
      <div className="w-full basis-full">
        <FolderNameForm
          label={t("folders.newFolderName")}
          pending={create.isPending}
          error={create.error ? errorMessage(create.error) : undefined}
          onSubmit={(name) => create.mutate(name, { onSuccess: () => setCreating(false) })}
          onCancel={() => {
            create.reset();
            setCreating(false);
          }}
        />
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={
              active
                ? t("folders.chipLabel", { name: active.name, count: active.recipeCount })
                : t("folders.title")
            }
            className={filterChipClass(Boolean(active))}
          />
        }
      >
        <FolderIcon
          aria-hidden="true"
          className={active ? "size-4" : "size-4 text-muted-foreground"}
        />
        {active ? (
          active.name
        ) : (
          <span className="hidden sm:inline">{t("folders.title")}</span>
        )}
        <ChevronDownIcon aria-hidden="true" className="size-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("folders.title")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={String(activeFolder ?? "")}
            onValueChange={(value) => onChange(value ? Number(value) : null)}
          >
            <DropdownMenuRadioItem value="" className="min-h-11">
              {t("folders.any")}
            </DropdownMenuRadioItem>
            {folders?.map((folder) => (
              <DropdownMenuRadioItem key={folder.id} value={String(folder.id)} className="min-h-11">
                <span className="flex-1">{folder.name}</span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {folder.recipeCount}
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="min-h-11" onClick={() => setCreating(true)}>
          <PlusIcon aria-hidden="true" />
          {t("folders.newFolder")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The sort label in the result line; it opens the sort menu. */
export function SortMenu({
  sort,
  ranked,
  onChange,
}: {
  sort: RecipeLibrarySort;
  ranked: boolean;
  onChange: (sort: RecipeLibrarySort) => void;
}) {
  const { t } = useTranslation("library");
  const label = useEnumLabel();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={t("sort.buttonLabel", { sort: label("sort", sort) })}
            className="-mr-2 flex min-h-11 min-w-0 items-center gap-1 rounded-full px-2 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          />
        }
      >
        <span className="line-clamp-2 text-right">
          {ranked ? t("sort.includeRanked", { sort: label("sort", sort) }) : label("sort", sort)}
        </span>
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("sort.menuTitle")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={sort}
            onValueChange={(value) => onChange(value as RecipeLibrarySort)}
          >
            {SORT_ORDER.map((option) => (
              <DropdownMenuRadioItem key={option} value={option} className="min-h-11">
                {label("sort", option)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
