"use client";

import { EyeIcon, ExternalLinkIcon, PlayIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { i18nFor } from "@/i18n/create-i18n";
import { useUiLanguage } from "@/i18n/format";
import type { UiLanguage } from "@/i18n/settings";
import { cn } from "@/lib/utils";
import type { InstagramEmbed } from "@/sources/instagram-embed";

/**
 * Tap-to-play for an Instagram post or reel through Instagram's official
 * embed. Nothing from Instagram loads until the member taps the play
 * button (privacy, speed, data use). The caller owns the open state: it
 * shows `InstagramPlayButton` over its own poster image, and swaps in
 * `InstagramPlayer` after the tap. Unmounting the player stops playback.
 */

/** "Play video" for reels; "View post" for /p/ posts, which may be photos. */
export function instagramPlayLabel(embed: InstagramEmbed, language: UiLanguage): string {
  const t = i18nFor(language).getFixedT(null, "recipe");
  return embed.kind === "reel" ? t("video.play") : t("video.viewPost");
}

export function InstagramPlayButton({
  embed,
  onPlay,
  stored = false,
  size = "default",
  className,
}: {
  embed: InstagramEmbed;
  onPlay: () => void;
  /** Foodorio plays its Stored video: always a video, not from Instagram. */
  stored?: boolean;
  /** "default" shows the label; "icon" is a 44px round button. */
  size?: "default" | "icon";
  className?: string;
}) {
  const { t } = useTranslation("recipe");
  const language = useUiLanguage();
  const video = stored || embed.kind === "reel";
  const label = stored ? t("video.play") : instagramPlayLabel(embed, language);
  const fromInstagram =
    embed.kind === "reel" ? t("video.playFromInstagram") : t("video.viewPostFromInstagram");
  const Icon = video ? PlayIcon : EyeIcon;

  return (
    <button
      type="button"
      onClick={(event) => {
        // Cards are links or carry their own actions; a play tap is only a play tap.
        event.preventDefault();
        event.stopPropagation();
        onPlay();
      }}
      aria-label={size === "icon" ? (stored ? label : fromInstagram) : undefined}
      data-testid={stored ? "stored-video-play" : "instagram-play"}
      className={cn(
        "flex items-center justify-center gap-2 rounded-full bg-black/45 text-white backdrop-blur-md transition-colors hover:bg-black/60 focus-visible:ring-3 focus-visible:ring-white/70 focus-visible:outline-none",
        size === "icon" ? "size-11" : "h-11 pr-4 pl-3 text-sm font-semibold",
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn("size-5", video && "fill-current")}
      />
      {size === "icon" ? null : label}
    </button>
  );
}

/**
 * For a post whose embed has no video file ("linkOnly", usual for reels
 * with licensed music): Instagram's embed shows only a still there, so
 * Foodorio offers a plain top-level link instead of the player. On iPhone
 * the link opens the Instagram app (universal link). Styled like
 * `InstagramPlayButton`, and like it only a tap on itself.
 */
export function InstagramWatchLink({
  embed,
  size = "default",
  className,
}: {
  embed: InstagramEmbed;
  /** "default" shows the label; "icon" is a 44px round link. */
  size?: "default" | "icon";
  className?: string;
}) {
  const { t } = useTranslation("recipe");

  return (
    <a
      href={embed.postUrl}
      target="_blank"
      rel="noreferrer"
      // Cards are links or carry their own actions; this tap only opens Instagram.
      onClick={(event) => event.stopPropagation()}
      draggable={false}
      aria-label={size === "icon" ? t("video.watchOnInstagram") : undefined}
      data-testid="instagram-watch"
      className={cn(
        "flex items-center justify-center gap-2 rounded-full bg-black/45 text-white backdrop-blur-md transition-colors hover:bg-black/60 focus-visible:ring-3 focus-visible:ring-white/70 focus-visible:outline-none",
        size === "icon" ? "size-11" : "h-11 pr-4 pl-3 text-sm font-semibold",
        className,
      )}
    >
      <ExternalLinkIcon aria-hidden="true" className="size-5" />
      {size === "icon" ? null : t("video.watchOnInstagram")}
    </a>
  );
}

/** Before Instagram reports the embed's height: a reel at a 390px screen width. */
const FALLBACK_HEIGHT = 640;
const MIN_HEIGHT = 320;
const MAX_HEIGHT = 1400;

/**
 * Instagram's embed page posts its content height to the parent window
 * (`{"type":"MEASURE","details":{"height":…}}`), the message that
 * Instagram's own embed.js uses to size the iframe.
 */
function useEmbedHeight(frame: React.RefObject<HTMLIFrameElement | null>) {
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        event.origin !== "https://www.instagram.com" ||
        event.source !== frame.current?.contentWindow
      ) {
        return;
      }

      try {
        const data: unknown =
          typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        const measured =
          data && typeof data === "object" && (data as { type?: unknown }).type === "MEASURE"
            ? Number((data as { details?: { height?: unknown } }).details?.height)
            : NaN;

        if (Number.isFinite(measured) && measured > 0) {
          setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(measured))));
        }
      } catch {
        // Not a message for us.
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frame]);

  return height;
}

export function InstagramPlayer({
  embed,
  title,
  onClose,
  fill = false,
  className,
}: {
  embed: InstagramEmbed;
  /** The Recipe or draft title, for the iframe's accessible name. */
  title: string;
  onClose: () => void;
  /**
   * Fill the parent's height and let the embed scroll inside it (cards).
   * Otherwise the iframe takes the height Instagram reports.
   */
  fill?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("recipe");
  const frame = useRef<HTMLIFrameElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const measured = useEmbedHeight(frame);

  useEffect(() => {
    closeButton.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      className={cn("flex flex-col gap-2", fill && "min-h-0", className)}
      data-testid="instagram-player"
    >
      <div
        className={cn(
          "relative w-full overflow-hidden rounded-2xl bg-white ring-1 ring-black/5 dark:ring-white/10",
          fill && "min-h-0 flex-1",
        )}
      >
        <iframe
          ref={frame}
          src={embed.embedUrl}
          title={
            embed.kind === "reel"
              ? t("video.instagramVideoTitle", { title })
              : t("video.instagramPostTitle", { title })
          }
          loading="lazy"
          // The member's tap inside the frame starts the video with sound.
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          // Scripts and Instagram's own cookies run the player; popups let
          // "Watch on Instagram" open the app or a new tab. No top navigation.
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
          referrerPolicy="no-referrer"
          className={cn("block w-full border-0", fill && "h-full")}
          style={fill ? undefined : { height: measured ?? FALLBACK_HEIGHT }}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <a
          href={embed.postUrl}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-primary hover:underline"
        >
          {t("video.openInInstagram")}
          <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
        </a>
        <button
          ref={closeButton}
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }}
          className="flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <XIcon aria-hidden="true" className="size-4" />
          {embed.kind === "reel" ? t("video.closeVideo") : t("video.closePost")}
        </button>
      </div>
    </div>
  );
}
