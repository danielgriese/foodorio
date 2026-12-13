/**
 * Instagram's official embed for a Source: the iframe page Instagram serves
 * at `/p/<shortcode>/embed/` (or `/reel/…/embed/`). Pure, shared by server
 * and client. When Foodorio keeps the post's video file (a Stored video,
 * src/sources/source-video.ts), its own player plays that file instead;
 * the embed stays the fallback.
 */
export type InstagramEmbed = {
  shortcode: string;
  /**
   * "reel": the URL path says the post is a video (`/reel/`, `/reels/`,
   * `/tv/`). "post": a `/p/` post, which may be a photo, a carousel, or a
   * video; the URL alone does not tell.
   */
  kind: "post" | "reel";
  /** The iframe URL, without query string. */
  embedUrl: string;
  /** The canonical post URL for "Open in Instagram". */
  postUrl: string;
};

/** Optional handle segment: instagram.com/<handle>/p/<shortcode>/ links exist. */
const PERMALINK = /^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)\/?/i;

export function instagramEmbed(sourceUrl: string | null | undefined): InstagramEmbed | null {
  if (!sourceUrl) {
    return null;
  }

  let url: URL;

  try {
    url = new URL(sourceUrl);
  } catch {
    return null;
  }

  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    !/(^|\.)instagram\.com$/i.test(url.hostname)
  ) {
    return null;
  }

  const match = PERMALINK.exec(url.pathname);

  if (!match) {
    return null;
  }

  const type = match[1].toLowerCase();
  const shortcode = match[2];
  // Instagram serves the embed for every media type under /p/ and /reel/;
  // /reels/ and /tv/ links use the /reel/ embed.
  const segment = type === "p" ? "p" : "reel";

  return {
    shortcode,
    kind: type === "p" ? "post" : "reel",
    embedUrl: `https://www.instagram.com/${segment}/${shortcode}/embed/`,
    postUrl: `https://www.instagram.com/${segment}/${shortcode}/`,
  };
}

/**
 * Whether Instagram's public embed plays the post in place:
 * - "playable": the embed page has the video file; the embed plays it.
 * - "linkOnly": a video post whose embed has no video file, only a still
 *   that links to Instagram (usual for reels with licensed music).
 * - "notVideo": a photo post, or a carousel without a video.
 * Unknown (null) until Foodorio read the embed page.
 */
export type InstagramPlayback = "playable" | "linkOnly" | "notVideo";

type SourceWithUrl = {
  url?: string | null;
  normalizedUrl?: string | null;
  /** The Stored video's public URL, when Foodorio kept the file. */
  videoUrl?: string | null;
  instagramPlayback?: InstagramPlayback | null;
};

/**
 * The first Instagram post among a Recipe's Source and Discovery Sources,
 * Source first.
 */
export function firstInstagramEmbed(
  sources: (SourceWithUrl | null | undefined)[],
): InstagramEmbed | null {
  for (const source of sources) {
    const embed = instagramEmbed(source?.normalizedUrl ?? source?.url);

    if (embed) {
      return embed;
    }
  }

  return null;
}

/** What a Recipe's player plays: the Stored video when there is one, else the embed. */
export type SourcePlayback = {
  embed: InstagramEmbed;
  /** Foodorio's own copy of the video file; null plays Instagram's embed. */
  videoUrl: string | null;
  /** Whether the embed plays in place; null while unknown. */
  instagramPlayback: InstagramPlayback | null;
};

/**
 * The Instagram post to play among a Recipe's Source and Discovery
 * Sources: the first one with a Stored video, else the first one.
 */
export function firstSourcePlayback(
  sources: (SourceWithUrl | null | undefined)[],
): SourcePlayback | null {
  const posts = sources.flatMap((source) => {
    const embed = instagramEmbed(source?.normalizedUrl ?? source?.url);
    return embed
      ? [
          {
            embed,
            videoUrl: source?.videoUrl || null,
            instagramPlayback: source?.instagramPlayback ?? null,
          },
        ]
      : [];
  });

  return posts.find((post) => post.videoUrl) ?? posts[0] ?? null;
}

/**
 * The embed cannot play this post in place: show "Watch on Instagram"
 * instead of Instagram's player. A Stored video always plays in Foodorio.
 */
export function watchOnInstagramOnly(
  playback: Pick<SourcePlayback, "videoUrl" | "instagramPlayback"> | null | undefined,
): boolean {
  return Boolean(playback && !playback.videoUrl && playback.instagramPlayback === "linkOnly");
}
