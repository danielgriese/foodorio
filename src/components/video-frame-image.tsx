"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { uploadPhoto } from "@/lib/photo-upload";

import { PhotoCropSheet } from "./photo-crop-sheet";
import type { VideoFrame } from "./stored-video-player";

/**
 * "Use this frame as Recipe image": the frame from the Stored video player
 * goes through the crop step (preselected to the full frame) and then the
 * existing photo upload route, like a photo the member took.
 */
export function useVideoFrameImage({
  uploadUrl,
  onUploaded,
}: {
  uploadUrl: string;
  onUploaded: (mediaId: number) => Promise<void> | void;
}) {
  const { t } = useTranslation("recipe");
  const [frame, setFrame] = useState<(VideoFrame & { url: string }) | null>(null);

  useEffect(
    () => () => {
      if (frame) URL.revokeObjectURL(frame.url);
    },
    [frame],
  );

  const sheet = (
    <PhotoCropSheet
      key={frame?.url ?? "none"}
      src={frame?.url ?? null}
      title={t("video.cropTitle")}
      wholePhoto={frame?.photo}
      initialAspect={frame ? { label: t("video.fullFrame"), value: frame.width / frame.height } : undefined}
      onCancel={() => setFrame(null)}
      onDone={async (photo) => {
        const mediaId = await uploadPhoto(uploadUrl, photo, "video-frame.jpg");
        await onUploaded(mediaId);
        setFrame(null);
      }}
    />
  );

  return {
    onFrame: (taken: VideoFrame) => setFrame({ ...taken, url: URL.createObjectURL(taken.photo) }),
    sheet,
  };
}
