/**
 * Instagram's official embed for a Source: the iframe page Instagram serves
 * at `/p/<shortcode>/embed/` (or `/reel/…/embed/`). Pure, shared by server
 * and client. Foodorio never downloads the post's media; the member plays
 * it inside Instagram's own player.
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

type SourceWithUrl = {
  url?: string | null;
  normalizedUrl?: string | null;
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
