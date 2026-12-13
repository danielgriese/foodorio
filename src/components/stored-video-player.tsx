"use client";

import { ExternalLinkIcon, ImageIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A still of the video, for "Use this frame as Recipe image". */
export type VideoFrame = { photo: Blob; width: number; height: number };

/**
 * Draws the current video frame to a canvas. Throws when the browser
 * refuses to read it (a "tainted" canvas: the video store sent no CORS
 * header).
 */
async function captureFrame(video: HTMLVideoElement): Promise<VideoFrame> {
  const width = video.videoWidth;
  const height = video.videoHeight;

  if (!width || !height) {
    throw new Error("The video has no picture yet. Play it, then pause on the frame you want.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")?.drawImage(video, 0, 0, width, height);
  const photo = await new Promise<Blob | null>((resolve, reject) => {
    try {
      canvas.toBlob(resolve, "image/jpeg", 0.9);
    } catch (error) {
      reject(error);
    }
  });

  if (!photo) {
    throw new Error("The frame could not be read.");
  }

  return { photo, width, height };
}

const NO_CORS_NOTE =
  "Taking a frame is not possible here: the video store does not allow reading the picture (CORS). The video still plays.";

/**
 * Foodorio's own player for a Stored video (the Instagram post's MP4 that
 * Foodorio keeps). A native `<video>`: inline on iPhone (`playsInline`),
 * the system controls, only metadata before the tap, and the Recipe image
 * as poster. The member's tap on the play button mounts it and starts
 * playback with sound; nothing plays on its own. Unmounting stops it.
 * "Open in Instagram" stays visible.
 *
 * With `onFrame`, the player offers "Use this frame as Recipe image". It
 * loads the video with `crossOrigin="anonymous"`, so a canvas may read the
 * picture when the store sends CORS headers. A store without them fails
 * that load: the player then reloads the video without CORS (it still
 * plays) and explains why the frame button is gone.
 */
export function StoredVideoPlayer({
  src,
  poster,
  title,
  postUrl,
  onClose,
  fill = false,
  className,
  onFrame,
}: {
  src: string;
  poster?: string | null;
  /** The Recipe or draft title, for the video's accessible name. */
  title: string;
  postUrl: string;
  onClose: () => void;
  /** Fill the parent's height (cards); otherwise a 9:16 frame. */
  fill?: boolean;
  className?: string;
  /** Offers "Use this frame as Recipe image" and receives the frame. */
  onFrame?: (frame: VideoFrame) => Promise<void> | void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [cors, setCors] = useState<"try" | "refused">(onFrame ? "try" : "refused");
  const [ready, setReady] = useState(false);
  const [frameError, setFrameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function takeFrame() {
    const element = video.current;
    if (!element) return;
    element.pause();
    setBusy(true);
    setFrameError(null);
    try {
      const frame = await captureFrame(element);
      await onFrame?.(frame);
    } catch (error) {
      if (error instanceof DOMException && error.name === "SecurityError") {
        setCors("refused");
      } else {
        setFrameError(error instanceof Error ? error.message : "The frame could not be read.");
      }
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    // Started right after the member's tap; if the browser still refuses,
    // the controls stay and the member taps play there.
    video.current?.play().catch(() => undefined);
  }, []);

  return (
    <div
      className={cn("flex flex-col gap-2", fill && "min-h-0", className)}
      data-testid="stored-video-player"
    >
      <div
        className={cn(
          "relative w-full overflow-hidden rounded-2xl bg-black ring-1 ring-black/5 dark:ring-white/10",
          fill && "min-h-0 flex-1",
        )}
      >
        <video
          // A new element when CORS is dropped, so the browser loads again.
          key={cors}
          ref={video}
          src={src}
          crossOrigin={onFrame && cors === "try" ? "anonymous" : undefined}
          onLoadedData={() => setReady(true)}
          onSeeked={() => setReady(true)}
          onError={() => {
            if (onFrame && cors === "try") {
              setReady(false);
              setCors("refused");
            }
          }}
          poster={poster ?? undefined}
          aria-label={`Video: ${title}`}
          playsInline
          controls
          preload="metadata"
          className={cn(
            "block w-full bg-black object-contain",
            fill ? "h-full" : "aspect-[9/16] max-h-[min(75dvh,720px)]",
          )}
        />
      </div>
      {onFrame && cors === "try" ? (
        <div className="flex flex-col gap-1">
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="self-start bg-card"
            disabled={!ready || busy}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void takeFrame();
            }}
          >
            <ImageIcon data-icon="inline-start" aria-hidden="true" />
            Use this frame as Recipe image
          </Button>
          {frameError ? (
            <p className="text-sm text-destructive" role="alert">
              {frameError}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Pause on the finished dish, then tap. You can crop it next.
            </p>
          )}
        </div>
      ) : onFrame ? (
        <p className="text-xs text-muted-foreground" data-testid="frame-unavailable">
          {NO_CORS_NOTE}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <a
          href={postUrl}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-primary hover:underline"
        >
          Open in Instagram
          <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
        </a>
        <button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }}
          className="flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <XIcon aria-hidden="true" className="size-4" />
          Close video
        </button>
      </div>
    </div>
  );
}
