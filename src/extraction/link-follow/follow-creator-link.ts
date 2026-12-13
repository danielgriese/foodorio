import { parseRecipePage } from "../structured-data";
import { collectCreatorLinks, type LinkVia } from "./creator-links";
import { BudgetExhaustedError, type FetchBudget } from "./fetch-budget";
import { findRecipeCandidates, rankTitledLinks, type RecipeCandidate } from "./find-recipe-on-site";
import { hostKind, isNonRecipePage, siteLabel, siteOrigin } from "./hosts";
import type { RobotsRules } from "./robots";
import { CONFIDENT_NAME_MATCH, isSameDish } from "./text-match";
import { memberMessage } from "../../i18n/server-messages";

/**
 * Follow the link: from an Instagram caption that points elsewhere ("link
 * in bio", "Rezept in der Bio", a Linktree, a domain) to the Recipe page on
 * the creator's website. Picks a page automatically only when its JSON-LD
 * Recipe name matches the dish; otherwise returns 2–3 candidates for the
 * member. Bounded by the FetchBudget; never bypasses paywalls, logins, or
 * robots.txt.
 */
export type LinkSearchState =
  | "found"
  | "paywalled"
  | "gated"
  | "blocked"
  | "notFound"
  | "noWebsite"
  | "candidates";

/** A page fetched by Foodorio's server, ready for the recipe-website reader. */
export type FetchedPage = { url: string; finalUrl: string; html: string; contentType: string | null };

export type LinkSearchOutcome = {
  state: LinkSearchState;
  /** Host of the website searched, or of the gated or blocked page. */
  site: string | null;
  /** found / paywalled: the Recipe page. */
  page: FetchedPage | null;
  /** candidates / notFound: pages the member may pick from (2–3). */
  candidates: { url: string; title: string }[];
  /** The creator's website to remember for later Captures. */
  website: { url: string; via: LinkVia } | null;
  /** How the Recipe page was reached, for the member message. */
  via: LinkVia | "picked" | null;
  profile: "notRead" | "read" | "refused";
};

export type FollowInput = {
  caption: string;
  dishName: string | null;
  handle: string | null;
  /** The remembered Creator website: a site to search, never a Recipe page. */
  knownWebsite: string | null;
  /** A website or recipe link the member just entered for this draft. */
  memberUrl?: string | null;
  /** A candidate page the member picked; read it without a name check. */
  pickedUrl?: string | null;
  /** The candidates shown with the pick, offered again if the pick fails. */
  otherCandidates?: { url: string; title: string }[];
};

export type ChooseCandidate = (input: {
  caption: string;
  dishName: string | null;
  candidates: { title: string; url: string }[];
}) => Promise<number | null>;

const PAGE_MAX_BYTES = 6_000_000;
const MAX_VERIFIED_PAGES = 2;
const MAX_CANDIDATES_SHOWN = 3;
const MIN_CANDIDATE_SCORE = 0.3;

type PageCheck =
  | { kind: "page"; page: FetchedPage; recipeName: string | null; hasRecipe: boolean; paywalled: boolean }
  | { kind: "blocked" }
  | { kind: "failed" };

async function readPage(url: string, budget: FetchBudget): Promise<PageCheck> {
  try {
    const response = await budget.fetch(url, {
      accept: "text/html,application/xhtml+xml",
      maxBytes: PAGE_MAX_BYTES,
    });
    const html = response.body.toString("utf8");
    const { recipe, access } = parseRecipePage(html, response.finalUrl);
    const content = recipe?.content;

    return {
      kind: "page",
      page: { url, finalUrl: response.finalUrl, html, contentType: response.contentType },
      recipeName: content?.title ?? null,
      hasRecipe: Boolean(content && ((content.ingredients?.length ?? 0) > 0 || (content.steps?.length ?? 0) > 0)),
      paywalled: access === "paywalled",
    };
  } catch (error) {
    if (error instanceof BudgetExhaustedError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : "";
    return /HTTP (401|402|403|429|451)/.test(message) ? { kind: "blocked" } : { kind: "failed" };
  }
}

function outcome(partial: Partial<LinkSearchOutcome> & Pick<LinkSearchOutcome, "state">): LinkSearchOutcome {
  return {
    site: null,
    page: null,
    candidates: [],
    website: null,
    via: null,
    profile: "notRead",
    ...partial,
  };
}

function isDeepPage(url: string): boolean {
  const { pathname } = new URL(url);
  return pathname.replace(/\/+$/, "").length > 1 && !isNonRecipePage(url);
}

export async function followCreatorLink(
  input: FollowInput,
  budget: FetchBudget,
  chooseCandidate: ChooseCandidate,
): Promise<LinkSearchOutcome> {
  const robotsCache = new Map<string, RobotsRules | null>();

  // A page the member picked from the candidates.
  if (input.pickedUrl) {
    const check = await readPage(input.pickedUrl, budget);
    const site = siteLabel(input.pickedUrl);

    if (check.kind === "page" && check.paywalled) {
      return outcome({ state: "paywalled", site, page: check.page, via: "picked" });
    }
    if (check.kind === "page" && check.hasRecipe) {
      return outcome({ state: "found", site, page: check.page, via: "picked" });
    }
    const others = (input.otherCandidates ?? []).filter((candidate) => candidate.url !== input.pickedUrl);
    return outcome({
      state: check.kind === "blocked" ? "blocked" : others.length > 0 ? "candidates" : "notFound",
      site,
      candidates: others,
      via: "picked",
    });
  }

  let links;

  try {
    links = await collectCreatorLinks(input, budget);
  } catch (error) {
    if (error instanceof BudgetExhaustedError) {
      return outcome({ state: "noWebsite" });
    }
    throw error;
  }

  const { profile } = links;
  let blockedSite: string | null = null;

  // 1. Direct links to a page on an own site (caption link, or a recipe
  //    link the member just entered): the creator or the member pointed
  //    there, so a page with a Recipe is accepted without a name check.
  const direct = links.websites.filter(
    (website) => (website.via === "caption" || website.via === "member") && isDeepPage(website.url),
  );

  for (const link of direct.slice(0, 2)) {
    if (budget.remainingFetches === 0) {
      break;
    }
    const check = await readPage(link.url, budget);
    if (check.kind === "page" && check.paywalled && check.recipeName) {
      return outcome({ state: "paywalled", site: siteLabel(link.url), page: check.page, via: link.via, profile });
    }
    if (check.kind === "page" && check.hasRecipe) {
      return outcome({
        state: "found",
        site: siteLabel(link.url),
        page: check.page,
        via: link.via,
        website: { url: `${siteOrigin(link.url)}/`, via: link.via },
        profile,
      });
    }
    if (check.kind === "blocked") {
      blockedSite = siteLabel(link.url);
    }
  }

  const website = links.websites[0] ?? null;
  const guessed = website?.via === "guess";
  // A guessed site is remembered only once a Recipe there matched the dish.
  const rememberedWebsite =
    website && !guessed
      ? { url: isDeepPage(website.url) ? `${siteOrigin(website.url)}/` : website.url, via: website.via }
      : null;

  if (!website && links.titledLinks.length === 0) {
    if (links.gated.length > 0) {
      return outcome({ state: "gated", site: siteLabel(links.gated[0].url), profile });
    }
    return outcome({ state: blockedSite ? "blocked" : "noWebsite", site: blockedSite, profile });
  }

  const site = website ? siteLabel(website.url) : siteLabel(links.titledLinks[0].url);

  if (!input.dishName) {
    return guessed
      ? outcome({ state: "noWebsite", profile })
      : outcome({ state: "notFound", site, website: rememberedWebsite, profile });
  }

  // 2. Candidates: link-page titles, then site discovery on up to 2 sites.
  const pool = new Map<string, RecipeCandidate>();
  const add = (candidate: RecipeCandidate) => {
    const key = candidate.url.replace(/\/+$/, "");
    if (!pool.has(key) || pool.get(key)!.score < candidate.score) {
      pool.set(key, candidate);
    }
  };

  rankTitledLinks(links.titledLinks, input.dishName).forEach(add);
  const best = () => Math.max(0, ...[...pool.values()].map((candidate) => candidate.score));

  try {
    for (const site of links.websites.slice(0, 2)) {
      if (best() >= CONFIDENT_NAME_MATCH) {
        break;
      }
      const found = await findRecipeCandidates(
        {
          // A recipe link names the site; an archive page is searched as given.
          websiteUrl: site.via === "caption" || site.via === "member" ? siteOrigin(site.url) + "/" : site.url,
          dishName: input.dishName,
        },
        budget,
        { reserveFetches: MAX_VERIFIED_PAGES, robotsCache },
      );
      found.forEach(add);
    }
  } catch (error) {
    if (!(error instanceof BudgetExhaustedError)) {
      throw error;
    }
  }

  const ranked = [...pool.values()]
    .filter((candidate) => candidate.score >= MIN_CANDIDATE_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  if (ranked.length === 0) {
    return guessed
      ? outcome({ state: "noWebsite", profile })
      : outcome({ state: "notFound", site, website: rememberedWebsite, profile });
  }

  // 3. Let the model choose among the top candidates, then verify.
  let chosen: number | null = null;

  try {
    chosen = await chooseCandidate({
      caption: input.caption,
      dishName: input.dishName,
      candidates: ranked.map(({ title, url }) => ({ title, url })),
    });
  } catch {
    chosen = null;
  }

  const order = [
    ...(chosen !== null ? [ranked[chosen]] : []),
    ...ranked.filter((_, index) => index !== chosen),
  ];
  const shown = order.slice(0, MAX_CANDIDATES_SHOWN).map(({ title, url }) => ({ title, url }));
  let verified = 0;

  for (const candidate of order) {
    if (verified >= MAX_VERIFIED_PAGES || budget.remainingFetches === 0 || budget.remainingMs() < 2_000) {
      break;
    }

    if (hostKind(candidate.url) === "newsletter") {
      if (candidate.score >= CONFIDENT_NAME_MATCH) {
        return outcome({ state: "gated", site: siteLabel(candidate.url), website: rememberedWebsite, profile });
      }
      continue;
    }

    verified += 1;
    const check = await readPage(candidate.url, budget);

    if (check.kind === "blocked") {
      blockedSite = siteLabel(candidate.url);
      continue;
    }

    if (check.kind !== "page" || !check.recipeName) {
      continue;
    }

    if (isSameDish(input.dishName, check.recipeName)) {
      return outcome({
        state: check.paywalled ? "paywalled" : "found",
        site: siteLabel(candidate.url),
        page: check.page,
        via: website?.via ?? "linkPage",
        website:
          rememberedWebsite ?? (guessed && website ? { url: website.url, via: "guess" as const } : null),
        profile,
      });
    }
  }

  return outcome({
    state: shown.length >= 1 ? "candidates" : blockedSite ? "blocked" : "notFound",
    site: blockedSite && shown.length === 0 ? blockedSite : site,
    candidates: shown,
    website: rememberedWebsite,
    profile,
  });
}

/** What the member reads on the Capture draft for each end state. */
export function linkSearchMessage(
  result: Pick<LinkSearchOutcome, "state" | "site" | "via" | "profile">,
  { handle, dishName }: { handle: string | null; dishName: string | null },
): string {
  // A message never holds an English fragment as a value: each wording is
  // its own catalog text, with and without the creator's handle.
  const creator = handle ? handle.replace(/^@/, "") : null;
  const site = result.site ?? "the website";

  switch (result.state) {
    case "found":
      switch (result.via) {
        case "picked":
          return memberMessage("linkSearch.foundPicked", { site });
        case "caption":
          return memberMessage("linkSearch.foundCaption", { site });
        case "member":
          return memberMessage("linkSearch.foundMember", { site });
        case "memory":
          return creator
            ? memberMessage("linkSearch.foundMemory", { site, handle: creator })
            : memberMessage("linkSearch.foundMemoryNoHandle", { site });
        case "guess":
          return creator
            ? memberMessage("linkSearch.foundGuess", { site, handle: creator })
            : memberMessage("linkSearch.foundGuessNoHandle", { site });
        case "linkPage":
          return creator
            ? memberMessage("linkSearch.foundLinkPage", { site, handle: creator })
            : memberMessage("linkSearch.foundLinkPageNoHandle", { site });
        default:
          return creator
            ? memberMessage("linkSearch.foundProfile", { site, handle: creator })
            : memberMessage("linkSearch.foundProfileNoHandle", { site });
      }
    case "paywalled":
      return memberMessage("capture.paywalled", { site });
    case "gated":
      return memberMessage("linkSearch.gated", { site });
    case "blocked":
      return memberMessage("linkSearch.blocked", { site });
    case "candidates":
      return result.via === "picked"
        ? memberMessage("linkSearch.candidatesAfterPick")
        : memberMessage("linkSearch.candidates", { site });
    case "notFound":
      if (result.via === "picked") {
        return memberMessage("linkSearch.notFoundAfterPick", { site });
      }
      return dishName
        ? memberMessage("linkSearch.notFoundDish", { site, dishName })
        : memberMessage("linkSearch.notFoundNoDish", { site });
    case "noWebsite":
      if (result.profile === "refused") {
        return creator
          ? memberMessage("linkSearch.profileRefused", { handle: creator })
          : memberMessage("linkSearch.profileRefusedNoHandle");
      }
      return creator
        ? memberMessage("linkSearch.noWebsite", { handle: creator })
        : memberMessage("linkSearch.noWebsiteNoHandle");
  }
}
