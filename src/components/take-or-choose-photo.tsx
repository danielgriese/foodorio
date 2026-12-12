"use client";

import { CameraIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { uploadPhoto } from "@/lib/photo-upload";
import { cn } from "@/lib/utils";

import { PhotoCropSheet } from "./photo-crop-sheet";

/**
 * "Take or choose a photo": one file input without `capture`, so iPhone
 * offers the camera and the photo library (screenshots included). The
 * chosen photo goes through the crop step, then uploads to `uploadUrl`.
 */
export function TakeOrChoosePhoto({
  label,
  uploadUrl,
  cropTitle,
  onUploaded,
  testId,
  className,
}: {
  label: string;
  uploadUrl: string;
  cropTitle: string;
  onUploaded: (mediaId: number) => Promise<void> | void;
  testId?: string;
  className?: string;
}) {
  const [chosen, setChosen] = useState<{ file: File; url: string } | null>(null);

  useEffect(() => () => {
    if (chosen) URL.revokeObjectURL(chosen.url);
  }, [chosen]);

  return (
    <>
      <label
        className={cn(
          buttonVariants({ variant: "outline", size: "touch" }),
          "cursor-pointer bg-card focus-within:ring-3 focus-within:ring-ring/50",
          className,
        )}
      >
        <CameraIcon data-icon="inline-start" aria-hidden="true" />
        {label}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          data-testid={testId}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) {
              setChosen({ file, url: URL.createObjectURL(file) });
            }
          }}
        />
      </label>
      <PhotoCropSheet
        key={chosen?.url ?? "none"}
        src={chosen?.url ?? null}
        title={cropTitle}
        wholePhoto={chosen?.file}
        onCancel={() => setChosen(null)}
        onDone={async (photo) => {
          const mediaId = await uploadPhoto(uploadUrl, photo, chosen?.file.name ?? "photo");
          await onUploaded(mediaId);
          setChosen(null);
        }}
      />
    </>
  );
}
