"use client";

import { useMutation } from "@tanstack/react-query";
import { TrashIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useServerMessage } from "@/i18n/use-server-message";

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
  const { t } = useTranslation("recipeForm");
  const { message } = useServerMessage();
  const uploadUrl = `/recipes/${recipeId}/image`;
  const remove = useMutation({
    mutationFn: async () => {
      const response = await fetch(uploadUrl, { method: "DELETE", credentials: "include" });
      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as { error?: string };
        // The route answers in English; `message` translates at display.
        throw new Error(result.error ? message(result.error) : t("photo.removeFailed"));
      }
    },
    onSuccess: onChanged,
  });

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex flex-wrap gap-1">
        <TakeOrChoosePhoto
          className="px-2.5 max-[380px]:text-xs"
          label={hasImage ? t("photo.change") : t("photo.add")}
          uploadUrl={uploadUrl}
          cropTitle={t("photo.cropTitle")}
          testId="recipe-photo-input"
          onUploaded={onChanged}
        />
        {hasImage ? (
          <Button
            type="button"
            variant="ghost"
            size="touch"
            className="px-2.5 max-[380px]:text-xs"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm(t("photo.confirmRemove"))) remove.mutate();
            }}
          >
            {remove.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <TrashIcon data-icon="inline-start" aria-hidden="true" />
            )}
            {t("photo.remove")}
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{t("photo.immediate")}</p>
      {remove.error ? (
        <p className="text-sm text-destructive" role="alert">
          {remove.error.message}
        </p>
      ) : null}
    </div>
  );
}
