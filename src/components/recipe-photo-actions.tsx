"use client";

import { useMutation } from "@tanstack/react-query";
import { TrashIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

import { TakeOrChoosePhoto } from "./take-or-choose-photo";

/**
 * Recipe edit: add or replace the Recipe image with a member photo (camera
 * or photo library, then the crop step), or remove the image. Both change
 * the Recipe at once through /recipes/<id>/image.
 */
export function RecipePhotoActions({
  recipeId,
  hasImage,
  onChanged,
}: {
  recipeId: number;
  hasImage: boolean;
  onChanged: () => Promise<void>;
}) {
  const uploadUrl = `/recipes/${recipeId}/image`;
  const remove = useMutation({
    mutationFn: async () => {
      const response = await fetch(uploadUrl, { method: "DELETE", credentials: "include" });
      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(result.error ?? "The image could not be removed.");
      }
    },
    onSuccess: onChanged,
  });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <TakeOrChoosePhoto
          label="Take or choose a photo"
          uploadUrl={uploadUrl}
          cropTitle="Crop the Recipe image"
          testId="recipe-photo-input"
          onUploaded={onChanged}
        />
        {hasImage ? (
          <Button
            type="button"
            variant="ghost"
            size="touch"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            {remove.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <TrashIcon data-icon="inline-start" aria-hidden="true" />
            )}
            Remove image
          </Button>
        ) : null}
      </div>
      {remove.error ? (
        <p className="text-sm text-destructive" role="alert">
          {remove.error.message}
        </p>
      ) : null}
    </div>
  );
}
