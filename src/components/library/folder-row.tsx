"use client";

import { FolderIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useServerMessage } from "@/i18n/use-server-message";
import { cn } from "@/lib/utils";

import { type RecipeFolderOption, useCreateRecipeFolder } from "../folders/folder-data";
import { FolderNameForm } from "../folders/folder-name-form";
import { filterChipClass } from "./quick-filter-row";

/**
 * The Household's Recipe folders as one row of chips, A–Z, each with its
 * Recipe count. One folder is active at a time: a tap on another folder
 * replaces it and a tap on the active folder clears it. The last chip
 * creates a folder. The row scrolls sideways and never wraps.
 */
export function FolderRow({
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

  if (!folders) {
    // Keep the row's height while the folders load.
    return <div aria-hidden="true" className="h-11" />;
  }

  if (creating) {
    return (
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
    );
  }

  return (
    <div
      role="group"
      aria-label={t("folders.title")}
      className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10"
    >
      {folders.map((folder) => {
        const active = folder.id === activeFolder;

        return (
          <button
            key={folder.id}
            type="button"
            aria-pressed={active}
            aria-label={t("folders.chipLabel", { name: folder.name, count: folder.recipeCount })}
            onClick={() => onChange(active ? null : folder.id)}
            className={filterChipClass(active)}
          >
            <FolderIcon
              aria-hidden="true"
              className={active ? "size-4" : "size-4 text-muted-foreground"}
            />
            {folder.name}
            <span aria-hidden="true" className="text-xs tabular-nums text-muted-foreground">
              {folder.recipeCount}
            </span>
          </button>
        );
      })}
      <button
        type="button"
        aria-label={t("folders.newFolder")}
        onClick={() => setCreating(true)}
        className={cn(
          filterChipClass(false),
          "border-dashed text-muted-foreground",
          folders.length > 0 && "w-9 justify-center px-0",
        )}
      >
        <PlusIcon aria-hidden="true" className="size-4 shrink-0" />
        {folders.length === 0 ? t("folders.newFolder") : null}
      </button>
    </div>
  );
}
