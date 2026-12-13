"use client";

import { CheckIcon, FolderIcon, PencilIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useServerMessage } from "@/i18n/use-server-message";
import { cn } from "@/lib/utils";

import { useMediaQuery } from "../library/use-library-state";
import {
  type RecipeFolderOption,
  useCreateRecipeFolder,
  useDeleteRecipeFolder,
  useRecipeFolders,
  useRenameRecipeFolder,
} from "./folder-data";
import { FolderNameForm } from "./folder-name-form";

/**
 * The "Folders" sheet of one Recipe (or of one Capture draft). It lists
 * every Recipe folder of the Household A–Z. A tap on a line puts the Recipe
 * in the folder or takes it out at once: there is no Save button. The last
 * line creates a folder and puts the Recipe in it. "Edit" gives each line
 * rename and delete.
 *
 * A bottom sheet on phones, a side sheet on wide screens.
 */
export function FoldersSheet({
  open,
  onOpenChange,
  selected,
  onChange,
  error,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The ids of the folders the Recipe is in. */
  selected: number[];
  /** Saves the Recipe's folders. Called on every tap. */
  onChange: (folderIds: number[]) => void;
  /** Why the last change was not saved, if it was not. */
  error?: string;
}) {
  const wide = useMediaQuery("(min-width: 768px)");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={wide ? "right" : "bottom"}
        showCloseButton={false}
        className={
          wide
            ? "w-full gap-0 bg-background p-0 outline-none data-[side=right]:sm:max-w-md"
            : "max-h-[88dvh] gap-0 rounded-t-3xl border-0 bg-background p-0 outline-none"
        }
      >
        {open ? (
          <FoldersSheetBody
            selected={selected}
            onChange={onChange}
            error={error}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

const LINE = "flex min-h-13 w-full items-center gap-3 px-5 text-left text-base";

function FoldersSheetBody({
  selected,
  onChange,
  error,
  onClose,
}: {
  selected: number[];
  onChange: (folderIds: number[]) => void;
  error?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation("library");
  const { errorMessage } = useServerMessage();
  const { data: folders, error: loadError } = useRecipeFolders();
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<RecipeFolderOption | null>(null);
  const create = useCreateRecipeFolder();
  const rename = useRenameRecipeFolder();
  const remove = useDeleteRecipeFolder();
  const toggle = (folderId: number) =>
    onChange(
      selected.includes(folderId)
        ? selected.filter((id) => id !== folderId)
        : [...selected, folderId],
    );
  const problem =
    error ?? (remove.error ? errorMessage(remove.error) : undefined);

  return (
    <>
      <SheetHeader className="flex-row items-center justify-between gap-2 border-b px-5 py-3">
        <div className="flex flex-col">
          <SheetTitle className="text-xl font-semibold">{t("folders.title")}</SheetTitle>
          <SheetDescription className="sr-only">
            {t("folders.description")}
          </SheetDescription>
        </div>
        <div className="flex items-center gap-1">
          {folders && folders.length > 0 ? (
            <Button
              variant="ghost"
              size="touch"
              className="text-primary"
              aria-pressed={editing}
              onClick={() => {
                setEditing(!editing);
                setRenaming(null);
                rename.reset();
              }}
            >
              {editing ? t("actions.done", { ns: "common" }) : t("actions.edit", { ns: "common" })}
            </Button>
          ) : null}
          <Button variant="ghost" size="icon-touch" aria-label={t("actions.close", { ns: "common" })} onClick={onClose}>
            <XIcon aria-hidden="true" />
          </Button>
        </div>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto overscroll-contain pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {problem ? (
          <p role="alert" className="px-5 py-2 text-sm text-destructive">
            {problem}
          </p>
        ) : null}
        {loadError ? (
          <p role="alert" className="px-5 py-3 text-sm text-destructive">
            {t("folders.loadFailed")} {errorMessage(loadError)}
          </p>
        ) : !folders ? (
          <p className="px-5 py-3 text-sm text-muted-foreground">{t("folders.loading")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border/60">
            {folders.length === 0 ? (
              <li className="px-5 py-3 text-sm text-muted-foreground">
                {t("folders.empty")}
              </li>
            ) : null}
            {folders.map((folder) => {
              const checked = selected.includes(folder.id);

              if (renaming === folder.id) {
                return (
                  <li key={folder.id} className="px-3 py-1">
                    <FolderNameForm
                      label={t("folders.folderName")}
                      initialName={folder.name}
                      pending={rename.isPending}
                      error={rename.error ? errorMessage(rename.error) : undefined}
                      onSubmit={(name) =>
                        rename.mutate(
                          { folderId: folder.id, name },
                          { onSuccess: () => setRenaming(null) },
                        )
                      }
                      onCancel={() => {
                        rename.reset();
                        setRenaming(null);
                      }}
                    />
                  </li>
                );
              }

              return (
                <li key={folder.id}>
                  {editing ? (
                    <div className={cn(LINE, "pr-2")}>
                      <FolderIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
                      <Button
                        variant="ghost"
                        size="icon-touch"
                        aria-label={t("folders.rename", { name: folder.name })}
                        onClick={() => {
                          rename.reset();
                          setRenaming(folder.id);
                        }}
                      >
                        <PencilIcon aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-touch"
                        className="text-destructive hover:text-destructive"
                        aria-label={t("folders.delete", { name: folder.name })}
                        onClick={() => {
                          remove.reset();
                          setDeleting(folder);
                        }}
                      >
                        <Trash2Icon aria-hidden="true" />
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      aria-label={t("folders.lineLabel", { name: folder.name })}
                      onClick={() => toggle(folder.id)}
                      className={cn(LINE, "transition-colors hover:bg-secondary/60 active:bg-secondary")}
                    >
                      <FolderIcon
                        aria-hidden="true"
                        className={cn(
                          "size-5 shrink-0",
                          checked ? "text-primary" : "text-muted-foreground",
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
                      <span className="text-sm tabular-nums text-muted-foreground">
                        {folder.recipeCount}
                      </span>
                      <CheckIcon
                        aria-hidden="true"
                        strokeWidth={2.5}
                        className={cn("size-5 shrink-0 text-primary", !checked && "invisible")}
                      />
                    </button>
                  )}
                </li>
              );
            })}
            <li>
              {creating ? (
                <div className="px-3 py-1">
                  <FolderNameForm
                    label={t("folders.newFolderName")}
                    pending={create.isPending}
                    error={create.error ? errorMessage(create.error) : undefined}
                    onSubmit={(name) =>
                      create.mutate(name, {
                        onSuccess: (folder) => {
                          setCreating(false);
                          // The Recipe goes into its new folder at once.
                          onChange([...selected, folder.id]);
                        },
                      })
                    }
                    onCancel={() => {
                      create.reset();
                      setCreating(false);
                    }}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    create.reset();
                    setCreating(true);
                  }}
                  className={cn(LINE, "font-medium text-primary hover:bg-secondary/60")}
                >
                  <PlusIcon aria-hidden="true" className="size-5 shrink-0" />
                  {t("folders.newFolder")}
                </button>
              )}
            </li>
          </ul>
        )}
      </div>

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("folders.deleteTitle", { name: deleting?.name ?? "" })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.recipeCount
                ? t("folders.deleteBody", { count: deleting.recipeCount })
                : t("folders.deleteBodyEmpty")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel size="touch">{t("folders.keep")}</AlertDialogCancel>
            <AlertDialogAction
              size="touch"
              variant="destructive"
              onClick={() => {
                if (deleting) {
                  remove.mutate(deleting.id);
                }
                setDeleting(null);
              }}
            >
              {t("folders.deleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
