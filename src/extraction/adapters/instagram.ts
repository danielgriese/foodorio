import { load } from "cheerio";

import { fetchPublic } from "../../sources/public-fetch";
import { hasRecipeContent } from "../../recipes/recipe-savability";
import { extractWithModel } from "../llm";
import { isWebSource } from "../source-page";
import { normalizeSourceUrl } from "../../sources/source-url";
import { recipeWebsiteAdapter } from "./recipe-website";
import type { ExtractionAdapter, ExtractionResult, SourceInput } from "../types";

/**
 * Instagram posts and reels. Reads only what Instagram publishes without a
 * login for a public permalink: the official embed page (caption, author,
 * thumbnail) and, as a fallback, the post page's Open Graph metadata. No
 * login, no private endpoints, no video download. The caption then goes
 * through model-assisted extraction; without a recipe in the caption the
 * draft is still ready (title, thumbnail, author, link) with warnings.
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

/** The official public embed (blockquote embed with caption). */
async function readEmbed(shortcode: string): Promise<Partial<InstagramPost>> {
  const page = await fetchPublic(
    `https://www.instagram.com/p/${shortcode}/embed/captioned/`,
    { accept: "text/html", maxBytes: MAX_PAGE_BYTES },
  );
  const $ = load(page.body.toString("utf8"));
  const caption = $(".Caption").first().clone();
  const author = $(".UsernameText").first().text().trim() || null;

  caption.find(".CaptionUsername, .CaptionComments").remove();
  caption.find("br").replaceWith("\n");

  return {
    caption: cleanCaption(caption.text()),
    author,
    imageUrl: $(".EmbeddedMediaImage").first().attr("src") ?? null,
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

/** Recipe page links a creator put in the caption ("full recipe: https://…"). */
function captionLinks(caption: string): string[] {
  const links = caption.match(/https?:\/\/[^\s"'<>)]+/gi) ?? [];
  return [
    ...new Set(
      links
        .map((link) => link.replace(/[.,;:!?…]+$/, ""))
        .filter((link) => {
          try {
            return !/(^|\.)(instagram\.com|instagr\.am|linktr\.ee|tapbio\.\w+)$/i.test(new URL(link).hostname);
          } catch {
            return false;
          }
        }),
    ),
  ].slice(0, 2);
}

/** Reads the first linked page that has a recipe; null when none does. */
async function readLinkedRecipe(caption: string): Promise<ExtractionResult | null> {
  for (const link of captionLinks(caption)) {
    try {
      const normalizedUrl = normalizeSourceUrl(link);
      const result = await recipeWebsiteAdapter.extract({ kind: "url", url: link, normalizedUrl });

      if (hasRecipeContent(result.content)) {
        return {
          ...result,
          linkedPage: { url: link, contentRead: true },
          warnings: [
            `Read from the recipe page linked in the caption (${new URL(link).hostname}).`,
            ...result.warnings,
          ],
        };
      }
    } catch {
      // A dead or blocked link leaves the caption-only draft.
    }
  }

  return null;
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

    if (!post.caption) {
      return {
        content: { ...attribution, title: `Instagram ${permalink.kind}` },
        warnings: ["Instagram shared no caption for this post."],
        method: "page-metadata",
        sourceCreator: attribution.creatorName,
      };
    }

    const assisted = await extractWithModel({
      text: post.caption,
      hint: `Caption of an Instagram ${permalink.kind} by @${post.author ?? "unknown"}. Hashtags and calls to action are not recipe content. If the caption only points elsewhere (link in bio, video), it holds no recipe. Give a short dish name as title.`,
    });
    const hasRecipe = hasRecipeContent(assisted.content);
    const linked = hasRecipe ? null : await readLinkedRecipe(post.caption);

    if (linked) {
      // The website page is the Recipe's Source; the post is where it was seen.
      return {
        content: {
          ...linked.content,
          imageUrl: linked.content.imageUrl ?? attribution.imageUrl,
          creatorName: linked.content.creatorName ?? attribution.creatorName,
        },
        warnings: linked.warnings,
        method: linked.method,
        classified: linked.classified,
        linkedPage: linked.linkedPage,
        sourceCreator: attribution.creatorName,
      };
    }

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
      sourceCreator: attribution.creatorName,
    };
  },
};
