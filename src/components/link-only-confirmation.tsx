"use client";

import { LinkIcon } from "lucide-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { RecipeContentInput } from "@/graphql/generated/graphql";
import { assessRecipeSavability, LINK_ONLY_WARNING } from "@/recipes/recipe-savability";

/**
 * Asks before saving a Recipe without ingredients and steps: it is kept as
 * a link to its Source. Any other content saves at once; the server applies
 * the same rule (src/recipes/recipe-savability.ts) and reports problems.
 */
export function useLinkOnlyConfirmation({ hasSourceLink }: { hasSourceLink: boolean }) {
  const [pendingSave, setPendingSave] = useState<(() => void) | null>(null);

  function confirmSave(content: RecipeContentInput, save: () => void) {
    const assessment = assessRecipeSavability(content, { hasSourceLink });

    if (assessment.savable && assessment.linkOnly) {
      setPendingSave(() => save);
      return;
    }

    save();
  }

  const dialog = (
    <AlertDialog
      open={pendingSave !== null}
      onOpenChange={(open) => {
        if (!open) setPendingSave(null);
      }}
    >
      <AlertDialogContent data-testid="link-only-confirmation">
        <AlertDialogHeader>
          <AlertDialogMedia>
            <LinkIcon />
          </AlertDialogMedia>
          <AlertDialogTitle>Save as a link?</AlertDialogTitle>
          <AlertDialogDescription>
            {LINK_ONLY_WARNING} You can capture it again later from the Recipe.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="touch">Go back</AlertDialogCancel>
          <AlertDialogAction
            size="touch"
            onClick={() => {
              const save = pendingSave;
              setPendingSave(null);
              save?.();
            }}
          >
            Save as link
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { confirmSave, dialog };
}
