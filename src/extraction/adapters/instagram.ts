import { load } from "cheerio";

import { fetchPublic } from "../../sources/public-fetch";
import { hasRecipeContent, recipeContentGaps } from "../../recipes/recipe-savability";
import { extractWithModel } from "../llm";
import { isWebSource } from "../source-page";
import type {
  ExtractionAdapter,
  ExtractionResult,
  SourceInput,
  SourceVideoCandidate,
} from "../types";

/**
 * Instagram posts and reels. Reads only what Instagram publishes without a
 * login for a public permalink: the official embed page (caption, author,
 * thumbnail, and the signed `video_url` of a video post) and, as a
 * fallback, the post page's Open Graph metadata. No login, no private
 * endpoints. The caption then goes through model-assisted extraction;
 * without a recipe in the caption the draft is still ready (title,
 * thumbnail, author, link) with warnings. The adapter only reports the
 * video file; the Capture workflow stores it in its own optional step
 * (src/sources/source-video.ts).
 */
const PERMALINK = /^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/;
const MAX_PAGE_BYTES = 3_000_000;

export const INSTAGRAM_BLOCKED_MESSAGE =
  "Instagram did not share this post without a login (it may be private, deleted, or blocked for automated reading). Paste the caption text instead.";

type InstagramPost = {
  shortcode: string;
  kind: "post" | "reel";
  caption: string | null;
  author: string | null;
  imageUrl: string | null;
  video: SourceVideoCandidate | null;
};

function parsePermalink(input: SourceInput) {
  if (!isWebSource(input)) {
    return null;
  }

  const url = new URL(input.normalizedUrl);

  if (!/(^|\.)instagram\.com$/i.test(url.hostname)) {
    return null;
  }

  const match = PERMALINK.exec(url.pathname);
  return match
    ? {
        shortcode: match[2],
        kind: match[1] === "p" ? ("post" as const) : ("reel" as const),
      }
    : null;
}

function cleanCaption(text: string): string | null {
  const cleaned = text
    .replace(/⁣|​/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\s*View all [\d,.]+ comments\s*$/i, "")
    .trim();
  return cleaned || null;
}

/** Instagram's video CDN hosts; a `video_url` elsewhere is ignored. */
const VIDEO_HOST = /(^|\.)(fbcdn\.net|cdninstagram\.com)$/i;

/**
 * The post's video file, from the JSON the embed page carries in a script.
 * The JSON is escaped once or twice (`video_url\":\"https:\\\/\\\/…`), so
 * slashes, quotes and `\u0026` are unescaped first. A carousel lists one
 * `video_url` per video slide: only the first is used (the others are not
 * handled yet). The duration is read only for a single video, where it
 * cannot belong to another slide.
 *
 * The URL is signed and expires in about a day: use it at once, never
 * store it.
 */
export function instagramVideoCandidate(html: string): SourceVideoCandidate | null {
  const text = html
    .replace(/\\+\//g, "/")
    .replace(/\\+"/g, '"')
    .replace(/\\+u0026/gi, "&")
    .replace(/&amp;/g, "&");
  const urls = [...text.matchAll(/"video_url"\s*:\s*"(https:\/\/[^"\s<>]+)"/g)]
    .map((match) => match[1])
    .filter((url) => {
      try {
        return VIDEO_HOST.test(new URL(url).hostname);
      } catch {
        return false;
      }
    });
  const unique = [...new Set(urls)];

  if (unique.length === 0) {
    return null;
  }

  const durations = [...text.matchAll(/"video_duration"\s*:\s*([\d.]+)/g)].map((match) =>
    Number(match[1]),
  );
  const duration = unique.length === 1 && durations.length === 1 ? durations[0] : null;

  return {
    url: unique[0],
    durationSeconds: duration != null && Number.isFinite(duration) && duration > 0 ? duration : null,
    otherVideos: unique.length - 1,
  };
}

function embedPageUrl(shortcode: string) {
  return `https://www.instagram.com/p/${shortcode}/embed/captioned/`;
}

/**
 * Reads only the video file of a public post or reel: for an existing
 * Source without a stored video ("Get video" on a Recipe). Returns null
 * when the link is no Instagram post or the embed page has no video.
 */
export async function readInstagramVideo(
  postUrl: string,
): Promise<SourceVideoCandidate | null> {
  const permalink = parsePermalink({ kind: "url", url: postUrl, normalizedUrl: postUrl });

  if (!permalink) {
    return null;
  }

  const page = await fetchPublic(embedPageUrl(permalink.shortcode), {
    accept: "text/html",
    maxBytes: MAX_PAGE_BYTES,
  });
  const html = page.body.toString("utf8");
  const candidate = instagramVideoCandidate(html);

  if (!candidate) {
    // What Instagram answered, without page content: tells a photo post
    // from a login page or a different page for this server's address.
    const title = /<title[^>]*>([^<]{0,80})/i.exec(html)?.[1]?.trim() ?? "";
    console.warn(
      `[instagram-video] no video link. shortcode=${permalink.shortcode} ` +
        `finalUrl=${page.finalUrl} contentType=${page.contentType} bytes=${page.body.length} ` +
        `video_url=${html.includes("video_url")} video_versions=${html.includes("video_versions")} ` +
        `login=${html.includes("/accounts/login")} embedMedia=${html.includes("EmbeddedMedia")} ` +
        `title="${title}"`,
    );
  }

  return candidate;
}

/** The official public embed (blockquote embed with caption). */
async function readEmbed(shortcode: string): Promise<Partial<InstagramPost>> {
  const page = await fetchPublic(embedPageUrl(shortcode), {
    accept: "text/html",
    maxBytes: MAX_PAGE_BYTES,
  });
  const html = page.body.toString("utf8");
  const $ = load(html);
  const caption = $(".Caption").first().clone();
  const author = $(".UsernameText").first().text().trim() || null;

  caption.find(".CaptionUsername, .CaptionComments").remove();
  caption.find("br").replaceWith("\n");

  return {
    caption: cleanCaption(caption.text()),
    author,
    imageUrl: $(".EmbeddedMediaImage").first().attr("src") ?? null,
    video: instagramVideoCandidate(html),
  };
}

/** Open Graph data of the post page (caption is quoted in og:title / description). */
async function readPostMetadata(
  shortcode: string,
  kind: InstagramPost["kind"],
  suppliedHtml?: string,
): Promise<Partial<InstagramPost>> {
  const html =
    suppliedHtml ??
    (
      await fetchPublic(
        `https://www.instagram.com/${kind === "post" ? "p" : "reel"}/${shortcode}/`,
        { accept: "text/html", maxBytes: 8_000_000 },
      )
    ).body.toString("utf8");
  const $ = load(html);
  const meta = (key: string) =>
    $(`meta[property="${key}"]`).attr("content") ??
    $(`meta[name="${key}"]`).attr("content") ??
    null;
  const description = meta("og:description") ?? meta("description");
  // "123 likes, 4 comments - author on June 1, 2024: "caption"."
  const quoted = description?.match(/^[^:]*?-\s*([\w.]+)\s+(?:on|am)\s[^:]+:\s*"([\s\S]*)"\.?\s*$/);

  return {
    caption: quoted ? cleanCaption(quoted[2]) : null,
    author: quoted?.[1] ?? null,
    imageUrl: meta("og:image"),
  };
}

function captionTitle(caption: string | null): string | null {
  const firstLine = caption
    ?.split("\n")
    .map((line) =>
      line.replace(/[#@][\w.]+|\p{Extended_Pictographic}|\uFE0F/gu, "").trim(),
    )
    .find((line) => /\p{L}{3}/u.test(line));
  return firstLine ? firstLine.slice(0, 90) : null;
}

/** A caption's first line is a dish name only when it is short. */
function shortDishName(line: string | null): string | null {
  return line && line.split(/\s+/).length <= 8 ? line : null;
}

/**
 * The caption sends the reader elsewhere for the full recipe: a link, a
 * domain, "link in bio", "Rezept in der Bio", "recipe on my blog", a
 * newsletter. Calls to comment for a DM are not a link to follow.
 */
const POINTS_ELSEWHERE = [
  /https?:\/\//i,
  /\b[a-z0-9-]+\.(com|de|net|org|at|ch|co\.uk|blog|kitchen|recipes)\b/i,
  /\b(link|links)\b[^.\n]{0,20}\b(bio|profile|profil)\b/i,
  /\bin (der|meiner|my|the) bio\b/i,
  /\b(recipe|rezept|ricetta|recette)\b[^\n]{0,60}\b(blog|website|webseite|site|seite|bio|newsletter|substack)\b/i,
  /\b(blog|website|webseite|newsletter|substack)\b[^\n]{0,40}\b(recipe|rezept)\b/i,
  /\b(full|whole|complete) recipe\b/i,
  /\b(ganze|ganzes|komplette|vollständige)[ns]? rezept\b/i,
  /\b(newsletter|news letter|substack|patreon)\b/i,
];

export function captionPointsElsewhere(caption: string): boolean {
  return POINTS_ELSEWHERE.some((pattern) => pattern.test(caption));
}

export const instagramAdapter: ExtractionAdapter = {
  name: "instagram",
  matches: (input) => parsePermalink(input) !== null,
  async extract(input): Promise<ExtractionResult> {
    const permalink = parsePermalink(input);

    if (!permalink) {
      throw new Error("This is not an Instagram post or reel link.");
    }

    const warnings: string[] = [];
    let post: Partial<InstagramPost> = {};

    try {
      post = await readEmbed(permalink.shortcode);
    } catch {
      // Embeds can be disabled by the creator; try the public page data.
    }

    if (!post.caption) {
      try {
        const metadata = await readPostMetadata(
          permalink.shortcode,
          permalink.kind,
          input.kind === "page" ? input.html : undefined,
        );
        post = {
          caption: post.caption ?? metadata.caption,
          author: post.author ?? metadata.author,
          imageUrl: post.imageUrl ?? metadata.imageUrl,
          video: post.video ?? null,
        };
      } catch {
        // Handled below: nothing public came back.
      }
    }

    if (!post.caption && !post.imageUrl) {
      throw new Error(INSTAGRAM_BLOCKED_MESSAGE);
    }

    const attribution = {
      publisher: "Instagram",
      creatorName: post.author ? `@${post.author}` : null,
      imageUrl: post.imageUrl ?? null,
    };

    const video = post.video ? { video: post.video } : {};

    if (!post.caption) {
      return {
        content: { ...attribution, title: `Instagram ${permalink.kind}` },
        warnings: ["Instagram shared no caption for this post."],
        method: "page-metadata",
        sourceCreator: attribution.creatorName,
        ...video,
      };
    }

    const assisted = await extractWithModel({
      text: post.caption,
      hint: `Caption of an Instagram ${permalink.kind} by @${post.author ?? "unknown"}. Hashtags and calls to action are not recipe content. If the caption only points elsewhere (link in bio, video), it holds no recipe. Give a short dish name as title.`,
    });
    const hasRecipe = hasRecipeContent(assisted.content);
    // Follow the link when the caption has no recipe, or only part of one
    // and says where the rest is. The search runs as its own Workflow step.
    const followUp =
      !hasRecipe ||
      (recipeContentGaps(assisted.content).length > 0 && captionPointsElsewhere(post.caption)) ||
      (captionPointsElsewhere(post.caption) && /\b(full|whole|ganze|ganzes|komplette)\b/i.test(post.caption))
        ? {
            caption: post.caption,
            handle: post.author ?? null,
            dishName: assisted.content.title ?? shortDishName(captionTitle(post.caption)),
          }
        : undefined;

    if (!hasRecipe) {
      warnings.push("The caption holds no recipe (it may be in the video or behind the link in bio).");
    }

    return {
      content: {
        ...assisted.content,
        title: assisted.content.title ?? captionTitle(post.caption) ?? `Instagram ${permalink.kind}`,
        description: assisted.content.description ?? (hasRecipe ? null : post.caption),
        ...attribution,
        creatorName: attribution.creatorName ?? assisted.content.creatorName ?? null,
      },
      warnings: hasRecipe ? [...warnings, ...assisted.warnings] : warnings,
      method: hasRecipe ? "model-assisted" : "page-metadata",
      classified: assisted.classified,
      ...(hasRecipe && assisted.estimates ? { estimates: assisted.estimates } : {}),
      sourceCreator: attribution.creatorName,
      followUp,
      ...video,
    };
  },
};
