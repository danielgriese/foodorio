import { load } from "cheerio";

import { BudgetExhaustedError, type FetchBudget } from "./fetch-budget";
import { isNonRecipePage, siteOrigin } from "./hosts";
import { readRobots, type RobotsRules } from "./robots";
import { CONFIDENT_NAME_MATCH, dishMatchScore, slugText } from "./text-match";

/**
 * Find the Recipe page for a dish on a creator's website. Discovery order:
 * WordPress REST search, sitemaps (recipe or post sitemaps first), then the
 * links of the given page (an archive page or the home page). HTML site
 * search is skipped: it is often disallowed and rendered by JavaScript.
 * Every discovery fetch obeys robots.txt. Returns candidates ranked by word
 * overlap with the dish name; the caller verifies them.
 */
export type RecipeCandidate = {
  url: string;
  title: string;
  /** 0–1 word overlap with the dish name. */
  score: number;
  via: "wordpress" | "sitemap" | "listing" | "linkPage";
};

const SITEMAP_MAX_BYTES = 3_000_000;
const LISTING_MAX_BYTES = 3_000_000;
const MAX_CHILD_SITEMAPS = 2;
const NOT_A_RECIPE_PAGE =
  /\/(category|categories|kategorie|tag|tags|author|autor|page|seite|search|suche|feed|wp-content|wp-json)(\/|$)|\.(jpg|jpeg|png|gif|webp|pdf|xml)$/i;

function isSameSite(url: string, origin: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    const site = new URL(origin).hostname.replace(/^www\./, "");
    return host === site || host.endsWith(`.${site}`);
  } catch {
    return false;
  }
}

function isRecipePageCandidate(url: string, origin: string): boolean {
  if (!isSameSite(url, origin) || isNonRecipePage(url)) {
    return false;
  }
  const { pathname } = new URL(url);
  return pathname.replace(/\/+$/, "").length > 1 && !NOT_A_RECIPE_PAGE.test(pathname);
}

/** Search words for a site search: the dish name without punctuation. */
function searchQuery(dishName: string): string {
  return dishName
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 6)
    .join(" ");
}

export function parseWordPressSearch(json: string): { url: string; title: string }[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    return (Array.isArray(parsed) ? parsed : []).flatMap((item) => {
      const record = item as { url?: unknown; title?: unknown };
      return typeof record.url === "string" && typeof record.title === "string"
        ? [{ url: record.url, title: load(`<p>${record.title}</p>`)("p").text() }]
        : [];
    });
  } catch {
    return [];
  }
}

export function parseSitemap(xml: string): {
  sitemaps: string[];
  pages: { url: string; title: string | null }[];
} {
  const $ = load(xml, { xml: true });
  const sitemaps = $("sitemapindex > sitemap > loc")
    .toArray()
    .map((element) => $(element).text().trim())
    .filter(Boolean);
  const pages = $("urlset > url")
    .toArray()
    .flatMap((element) => {
      const url = $(element).children("loc").first().text().trim();
      const title = $(element).find("image\\:title").first().text().trim() || null;
      return url ? [{ url, title }] : [];
    });

  return { sitemaps, pages };
}

/** Recipe and post sitemaps first; page, taxonomy, and media sitemaps last. */
function rankChildSitemaps(urls: string[]): string[] {
  const rank = (url: string) =>
    /recipe|rezept/i.test(url)
      ? 0
      : /post|blog|article|beitrag/i.test(url)
        ? 1
        : /page|categor|tag|author|image|video|product|attachment/i.test(url)
          ? 3
          : 2;
  return [...urls].sort((a, b) => rank(a) - rank(b)).filter((url) => rank(url) < 3);
}

export function parseListingLinks(html: string, pageUrl: string): { url: string; title: string }[] {
  const $ = load(html);
  $("script, style, noscript, svg").remove();

  return $("a[href]")
    .toArray()
    .flatMap((element) => {
      try {
        const url = new URL($(element).attr("href") ?? "", pageUrl);
        url.hash = "";
        const title =
          $(element).attr("title")?.trim() ||
          $(element).text().replace(/\s+/g, " ").trim() ||
          $(element).find("img").attr("alt")?.trim() ||
          "";
        return [{ url: url.toString(), title }];
      } catch {
        return [];
      }
    });
}

export type SiteSearch = {
  /** Fetches to keep for verifying candidate pages. */
  reserveFetches: number;
  robotsCache: Map<string, RobotsRules | null>;
};

export async function findRecipeCandidates(
  { websiteUrl, dishName }: { websiteUrl: string; dishName: string },
  budget: FetchBudget,
  { reserveFetches, robotsCache }: SiteSearch,
): Promise<RecipeCandidate[]> {
  const origin = siteOrigin(websiteUrl);
  const candidates = new Map<string, RecipeCandidate>();
  const canSpend = () => budget.remainingFetches > reserveFetches && budget.remainingMs() > 5_000;
  const best = () => Math.max(0, ...[...candidates.values()].map((candidate) => candidate.score));

  function consider(url: string, title: string | null, via: RecipeCandidate["via"]) {
    if (!isRecipePageCandidate(url, origin)) {
      return;
    }
    const text = `${title ?? ""} ${slugText(url)}`;
    const score = dishMatchScore(dishName, text);
    const key = url.replace(/\/+$/, "");
    const previous = candidates.get(key);

    if (score > 0 && (!previous || previous.score < score)) {
      candidates.set(key, { url, title: title?.trim() || slugText(url), score, via });
    }
  }

  async function attempt<T>(work: () => Promise<T>): Promise<T | null> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof BudgetExhaustedError) {
        throw error;
      }
      return null;
    }
  }

  if (!canSpend()) {
    return [];
  }

  const robots = await readRobots(origin, budget, robotsCache);

  if (!robots) {
    return [];
  }

  const query = searchQuery(dishName);

  // 1. WordPress REST search (most creator blogs run WordPress).
  if (query && canSpend() && robots.isAllowed("/wp-json/wp/v2/search")) {
    const response = await attempt(() =>
      budget.fetch(`${origin}/wp-json/wp/v2/search?search=${encodeURIComponent(query)}&per_page=10`, {
        accept: "application/json",
        maxBytes: 500_000,
      }),
    );
    for (const hit of parseWordPressSearch(response?.body.toString("utf8") ?? "")) {
      consider(hit.url, hit.title, "wordpress");
    }
  }

  // 2. Sitemaps: descriptive slugs and image titles.
  if (best() < CONFIDENT_NAME_MATCH && canSpend()) {
    const roots = robots.sitemaps.length > 0 ? robots.sitemaps.slice(0, 1) : [`${origin}/sitemap.xml`];
    const queue = [...roots];
    let children = 0;

    while (queue.length > 0 && canSpend() && best() < CONFIDENT_NAME_MATCH) {
      const sitemapUrl = queue.shift()!;

      if (!isSameSite(sitemapUrl, origin) || !robots.isAllowed(new URL(sitemapUrl).pathname)) {
        continue;
      }

      const response = await attempt(() =>
        budget.fetch(sitemapUrl, { accept: "application/xml,text/xml", maxBytes: SITEMAP_MAX_BYTES }),
      );
      const sitemap = parseSitemap(response?.body.toString("utf8") ?? "");

      for (const page of sitemap.pages) {
        consider(page.url, page.title, "sitemap");
      }

      for (const child of rankChildSitemaps(sitemap.sitemaps)) {
        if (children < MAX_CHILD_SITEMAPS) {
          queue.push(child);
          children += 1;
        }
      }
    }
  }

  // 3. The links of the given page (an archive page, or the home page).
  if (best() < CONFIDENT_NAME_MATCH && canSpend() && robots.isAllowed(new URL(websiteUrl).pathname)) {
    const response = await attempt(() =>
      budget.fetch(websiteUrl, { accept: "text/html", maxBytes: LISTING_MAX_BYTES }),
    );
    for (const link of parseListingLinks(response?.body.toString("utf8") ?? "", response?.finalUrl ?? websiteUrl)) {
      consider(link.url, link.title, "listing");
    }
  }

  return [...candidates.values()].sort((a, b) => b.score - a.score).slice(0, 10);
}

/** Scores link-page titles (Linktree) against the dish name. */
export function rankTitledLinks(
  links: { url: string; title: string | null }[],
  dishName: string,
): RecipeCandidate[] {
  return links
    .flatMap((link) => {
      const score = dishMatchScore(dishName, `${link.title ?? ""} ${slugText(link.url)}`);
      return score > 0
        ? [{ url: link.url, title: link.title ?? slugText(link.url), score, via: "linkPage" as const }]
        : [];
    })
    .sort((a, b) => b.score - a.score);
}
