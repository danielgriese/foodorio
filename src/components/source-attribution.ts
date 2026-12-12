/**
 * How a Recipe's Source is named and opened in the UI. A Source without a
 * URL (photographed pages, pasted text, written by hand) has no link.
 */
type SourceLike = {
  kind?: string | null;
  page?: string | null;
  normalizedUrl?: string | null;
  creatorHandle?: string | null;
};

const KIND_LABELS: Record<string, string> = {
  photo: "Photographed pages",
  text: "Pasted recipe",
  manual: "Written by hand",
};

export function sourceLabel(source: SourceLike | null | undefined): string | null {
  if (!source) {
    return null;
  }

  if (source.normalizedUrl) {
    return new URL(source.normalizedUrl).hostname.replace(/^www\./, "");
  }

  return KIND_LABELS[source.kind ?? ""] ?? null;
}

/** "p. 42" for photographed book or magazine pages. */
export function sourcePageLabel(source: SourceLike | null | undefined): string | null {
  const page = source?.page?.trim();
  return page ? `p. ${page}` : null;
}

/** The label of the link that opens the Source, e.g. "Open in Cookidoo". */
export function openSourceLabel(source: SourceLike): string {
  const host = source.normalizedUrl ? new URL(source.normalizedUrl).hostname : "";

  if (/(^|\.)cookidoo\./.test(host)) {
    return "Open in Cookidoo";
  }

  if (/(^|\.)instagram\.com$/.test(host)) {
    return "Open in Instagram";
  }

  return "Open original";
}

/** "Recipe from minimalistbaker.com": the Source of a Recipe that also has Discovery Sources. */
export function recipeFromLabel(source: SourceLike): string | null {
  const label = sourceLabel(source);
  return label ? `Recipe from ${label}` : null;
}

/** "Seen on Instagram · @minimalistbaker": a Discovery Source. */
export function seenOnLabel(source: SourceLike): string {
  const host = source.normalizedUrl ? new URL(source.normalizedUrl).hostname : "";
  const place = /(^|\.)instagram\.com$/.test(host)
    ? "Instagram"
    : /(^|\.)tiktok\.com$/.test(host)
      ? "TikTok"
      : (sourceLabel(source) ?? "another Source");

  return [`Seen on ${place}`, source.creatorHandle?.trim() || null].filter(Boolean).join(" · ");
}
