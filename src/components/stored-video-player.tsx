"use client";

import { ExternalLinkIcon, XIcon } from "lucide-react";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

/**
 * Foodorio's own player for a Stored video (the Instagram post's MP4 that
 * Foodorio keeps). A native `<video>`: inline on iPhone (`playsInline`),
 * the system controls, only metadata before the tap, and the Recipe image
 * as poster. The member's tap on the play button mounts it and starts
 * playback with sound; nothing plays on its own. Unmounting stops it.
 * "Open in Instagram" stays visible.
 */
export function StoredVideoPlayer({
  src,
  poster,
  title,
  postUrl,
  onClose,
  fill = false,
  className,
  children,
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
  /** Extra actions under the video. */
  children?: React.ReactNode;
}) {
  const video = useRef<HTMLVideoElement>(null);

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
          ref={video}
          src={src}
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
      {children}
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
