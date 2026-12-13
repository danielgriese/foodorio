"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

/** Same limit as the server rule (src/recipes/recipe-folder-rules.ts). */
export const FOLDER_NAME_MAX = 30;

/**
 * One line to type a folder name: for a new folder and for a rename.
 * `onSubmit` rejects with the message to show (for example a duplicate name).
 */
export function FolderNameForm({
  label,
  initialName = "",
  pending,
  error,
  onSubmit,
  onCancel,
  className,
}: {
  label: string;
  initialName?: string;
  pending: boolean;
  error?: string;
  onSubmit: (name: string) => void;
  onCancel: () => void;
  className?: string;
}) {
  const { t } = useTranslation("library");
  const [name, setName] = useState(initialName);
  const trimmed = name.trim();

  return (
    <form
      className={cn("flex min-w-0 flex-col gap-1", className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (trimmed && !pending) {
          onSubmit(trimmed);
        }
      }}
    >
      <div className="flex items-center gap-1">
        <input
          // The member asked for this field with a tap.
          autoFocus
          aria-label={label}
          aria-invalid={error ? true : undefined}
          value={name}
          maxLength={FOLDER_NAME_MAX}
          enterKeyHint="done"
          autoCapitalize="sentences"
          autoComplete="off"
          placeholder={label}
          // A rename starts with the old name selected, ready to be replaced.
          onFocus={(event) => event.target.select()}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              onCancel();
            }
          }}
          className="h-11 min-w-0 flex-1 rounded-full border border-input bg-card px-4 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive"
        />
        <button
          type="submit"
          disabled={!trimmed || pending}
          aria-label={t("folders.saveName")}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-40"
        >
          {pending ? <Spinner /> : <CheckIcon aria-hidden="true" className="size-5" />}
        </button>
        <button
          type="button"
          onClick={onCancel}
          aria-label={t("actions.cancel", { ns: "common" })}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <XIcon aria-hidden="true" className="size-5" />
        </button>
      </div>
      {error ? (
        <p role="alert" className="px-4 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
