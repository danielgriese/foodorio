import { load } from "cheerio";

import { BudgetExhaustedError, type FetchBudget } from "./fetch-budget";
import { hostKind, isNonRecipePage, siteOrigin } from "./hosts";

/**
 * Creator links: where an Instagram creator points for the full Recipe.
 * Sources, in order: URLs and domain names in the caption, the remembered
 * Creator website, the creator's public profile page (bio links and bio
 * text, one fetch), and a Linktree page (link titles). Instagram may refuse
 * the profile or change its format; that only means fewer links.
 */
export type LinkVia = "caption" | "linkPage" | "profile" | "bio" | "memory" | "member" | "guess";

export type CreatorLink = { url: string; title: string | null; via: LinkVia };

export type CreatorLinks = {
  /** Own-website pages (home page, archive, or recipe page), best first. */
  websites: CreatorLink[];
  /** Links with titles from a link page, matched against the dish name. */
  titledLinks: CreatorLink[];
  /** Newsletter or email-gated links (Substack, Kit, …). */
  gated: CreatorLink[];
  /** "refused": Instagram did not share the profile (login wall, error). */
  profile: "notRead" | "read" | "refused";
  /** Link pages Foodorio cannot read without JavaScript (Later, Beacons). */
  unreadableLinkPages: string[];
};

const URL_PATTERN = /https?:\/\/[^\s"'<>)\]]+/gi;
const DOMAIN_PATTERN =
  /(?<![@\w./-])((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:com|de|net|org|at|ch|co\.uk|uk|blog|io|me|kitchen|recipes|cooking|food|eu|fr|it|es|nl|ca|com\.au|nz))(\/[^\s"'<>)\]]*)?(?![\w-])/gi;
const PROFILE_MAX_BYTES = 3_000_000;
const LINK_PAGE_MAX_BYTES = 2_000_000;

function cleanUrl(value: string): string | null {
  const trimmed = value.replace(/[.,;:!?…]+$/, "");

  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Full URLs and bare domain names ("recipe on cookieandkate.com") in a text. */
export function textLinks(text: string): string[] {
  const urls = (text.match(URL_PATTERN) ?? []).flatMap((url) => cleanUrl(url) ?? []);
  const withoutUrls = text.replace(URL_PATTERN, " ");
  const domains = [...withoutUrls.matchAll(DOMAIN_PATTERN)].flatMap((match) =>
    cleanUrl(`https://${match[1].toLowerCase()}${match[2] ?? ""}`) ?? [],
  );

  return [...new Set([...urls, ...domains])];
}

/** Reads `"bio_links":[…]` and `"biography":"…"` from the profile page HTML. */
export function parseProfileLinks(html: string): {
  links: { url: string; title: string | null }[];
  biography: string | null;
} | null {
  const start = html.indexOf('"bio_links":[');

  if (start < 0) {
    return null;
  }

  // Bracket-match the JSON array (strings may contain brackets).
  const arrayStart = start + '"bio_links":'.length;
  let depth = 0;
  let inString = false;
  let end = -1;

  for (let index = arrayStart; index < html.length; index += 1) {
    const char = html[index];

    if (inString) {
      if (char === "\\") {
        index += 1;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === "[" || char === "{") {
      depth += 1;
    } else if (char === "]" || char === "}") {
      depth -= 1;
      if (depth === 0) {
        end = index + 1;
        break;
      }
    }
  }

  let links: { url: string; title: string | null }[] = [];

  try {
    const parsed = JSON.parse(html.slice(arrayStart, end)) as unknown;
    links = (Array.isArray(parsed) ? parsed : []).flatMap((item) => {
      const record = item as { url?: unknown; title?: unknown };
      const url = typeof record.url === "string" ? cleanUrl(record.url) : null;
      return url
        ? [{ url, title: typeof record.title === "string" && record.title.trim() ? record.title.trim() : null }]
        : [];
    });
  } catch {
    links = [];
  }

  const bio = /"biography":"((?:[^"\\]|\\.)*)"/.exec(html);
  let biography: string | null = null;

  if (bio) {
    try {
      biography = JSON.parse(`"${bio[1]}"`) as string;
    } catch {
      biography = null;
    }
  }

  return { links, biography };
}

/** Linktree: `__NEXT_DATA__` holds `props.pageProps.links[]` with titles. */
export function parseLinkPage(html: string): { url: string; title: string | null }[] {
  const $ = load(html);
  const nextData = $("script#__NEXT_DATA__").text();

  if (nextData) {
    try {
      const data = JSON.parse(nextData) as {
        props?: { pageProps?: { links?: { title?: unknown; url?: unknown }[] } };
      };
      const links = data.props?.pageProps?.links ?? [];
      return links.flatMap((link) => {
        const url = typeof link.url === "string" ? cleanUrl(link.url) : null;
        return url ? [{ url, title: typeof link.title === "string" ? link.title.trim() || null : null }] : [];
      });
    } catch {
      // Fall back to plain links.
    }
  }

  return $("a[href^='http']")
    .toArray()
    .flatMap((element) => {
      const url = cleanUrl($(element).attr("href") ?? "");
      const title = $(element).text().replace(/\s+/g, " ").trim();
      return url ? [{ url, title: title || null }] : [];
    });
}

function isReadableLinkPage(url: string): boolean {
  return /(^|\.)linktr\.ee$/i.test(new URL(url).hostname);
}

export async function collectCreatorLinks(
  {
    caption,
    handle,
    knownWebsite,
    memberUrl = null,
  }: {
    caption: string;
    handle: string | null;
    /** The remembered Creator website: a site to search. */
    knownWebsite: string | null;
    /** A website or recipe link the member just entered for this draft. */
    memberUrl?: string | null;
  },
  budget: FetchBudget,
): Promise<CreatorLinks> {
  const result: CreatorLinks = {
    websites: [],
    titledLinks: [],
    gated: [],
    profile: "notRead",
    unreadableLinkPages: [],
  };
  const linkPages: string[] = [];
  const seen = new Set<string>();

  function add(url: string, title: string | null, via: LinkVia) {
    const kind = hostKind(url);
    const key = `${kind}:${url}`;

    if (seen.has(key)) {
      return;
    }
    seen.add(key);

    if (kind === "linkPage") {
      linkPages.push(url);
    } else if (kind === "newsletter") {
      result.gated.push({ url, title, via });
    } else if (kind === "website" && !isNonRecipePage(url)) {
      // Legal, shop, course, or cookbook pages are skipped: they may be on
      // someone else's site. The creator's own site usually has its own link.
      if (!result.websites.some((website) => website.url === url)) {
        result.websites.push({ url, title, via });
      }
    }
  }

  if (memberUrl) {
    add(memberUrl, null, "member");
  }

  for (const url of textLinks(caption)) {
    add(url, null, "caption");
  }

  if (knownWebsite) {
    add(knownWebsite, null, "memory");
  }

  const needsProfile = result.websites.length === 0 && linkPages.length === 0 && handle;

  if (needsProfile) {
    try {
      const page = await budget.fetch(`https://www.instagram.com/${encodeURIComponent(handle)}/`, {
        accept: "text/html",
        maxBytes: PROFILE_MAX_BYTES,
      });
      const profile = parseProfileLinks(page.body.toString("utf8"));
      result.profile = profile ? "read" : "refused";

      for (const link of profile?.links ?? []) {
        add(link.url, link.title, "profile");
      }

      for (const url of textLinks(profile?.biography ?? "")) {
        add(url, null, "bio");
      }
    } catch (error) {
      if (error instanceof BudgetExhaustedError) {
        throw error;
      }
      result.profile = "refused";
    }
  }

  const readable = linkPages.find(isReadableLinkPage);
  result.unreadableLinkPages = linkPages.filter((url) => !isReadableLinkPage(url));

  if (readable && budget.remainingFetches > 2) {
    try {
      const page = await budget.fetch(readable, { accept: "text/html", maxBytes: LINK_PAGE_MAX_BYTES });
      const links = parseLinkPage(page.body.toString("utf8"));
      const origins = new Map<string, number>();

      for (const link of links) {
        const kind = hostKind(link.url);
        if (kind === "website" || kind === "newsletter") {
          result.titledLinks.push({ ...link, via: "linkPage" });
        }
        if (kind === "website" && !isNonRecipePage(link.url)) {
          const origin = siteOrigin(link.url);
          origins.set(origin, (origins.get(origin) ?? 0) + 1);
        }
      }

      // The creator's own site is the one most of the link page points to.
      const [mainSite] = [...origins.entries()].sort((a, b) => b[1] - a[1]);
      if (mainSite) {
        add(`${mainSite[0]}/`, null, "linkPage");
      }
    } catch (error) {
      if (error instanceof BudgetExhaustedError) {
        throw error;
      }
      result.unreadableLinkPages.push(readable);
    }
  }

  // Many creators publish on <handle>.com while their bio link is a
  // JavaScript-only link page. A guess is only a place to look.
  if (
    result.websites.length === 0 &&
    result.titledLinks.length === 0 &&
    result.gated.length === 0 &&
    handle &&
    /^[a-z0-9]{4,30}$/i.test(handle)
  ) {
    result.websites.push({ url: `https://${handle.toLowerCase()}.com/`, title: null, via: "guess" });
  }

  return result;
}
