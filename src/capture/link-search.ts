import type { PayloadRequest } from "payload";

import {
  extractFetchedPage,
  type ClassifyRecipe,
  type FollowUp,
  type RecipeExtraction,
} from "../extraction";
import { chooseRecipeCandidate, classifyWithModel } from "../extraction/llm";
import { createFetchBudget, type PageFetch } from "../extraction/link-follow/fetch-budget";
import {
  followCreatorLink,
  linkSearchMessage,
  type ChooseCandidate,
  type LinkSearchOutcome,
  type LinkSearchState,
} from "../extraction/link-follow/follow-creator-link";
import { hasRecipeContent } from "../recipes/recipe-savability";
import { findCreatorWebsite, normalizeHandle, rememberCreatorWebsite } from "./creator-websites";

/**
 * Follow the link for one Capture draft: run the bounded search
 * (src/extraction/link-follow), read the found page, merge it with the
 * caption result, and remember the creator's website. Never throws: a
 * failed search keeps the caption result and says so.
 */
export type LinkSearchData = {
  state: LinkSearchState | "failed";
  message: string;
  site: string | null;
  handle: string | null;
  dishName: string | null;
  caption: string | null;
  candidates: { url: string; title: string }[];
  rerun: null;
  pickedUrl: null;
  fetches: number;
  durationMs: number;
};

export type LinkSearchDeps = {
  fetch?: PageFetch;
  chooseCandidate?: ChooseCandidate;
  classify?: ClassifyRecipe;
  maxFetches?: number;
  timeLimitMs?: number;
};

export const LINK_SEARCH_FAILED_MESSAGE =
  "Foodorio could not finish the search on the creator's website. The caption result is kept.";

function mergeFound(base: RecipeExtraction, site: RecipeExtraction, url: string): RecipeExtraction {
  return {
    ...site,
    content: {
      ...site.content,
      imageUrl: site.content.imageUrl ?? base.content.imageUrl,
      creatorName: site.content.creatorName ?? base.sourceCreator ?? base.content.creatorName,
    },
    linkedPage: { url, contentRead: true },
    sourceCreator: base.sourceCreator,
  };
}

/** The caption result stays; the paywalled page adds its title, image, and site name. */
function mergePaywalled(base: RecipeExtraction, site: RecipeExtraction, url: string): RecipeExtraction {
  const captionHasRecipe = hasRecipeContent(base.content);

  return {
    ...base,
    content: {
      ...base.content,
      title: captionHasRecipe ? base.content.title : site.content.title || base.content.title,
      imageUrl: site.content.imageUrl ?? base.content.imageUrl,
      publisher: site.content.publisher ?? base.content.publisher,
    },
    linkedPage: { url, contentRead: false },
  };
}

export async function searchCreatorRecipe(
  req: PayloadRequest,
  {
    householdId,
    base,
    followUp,
    pickedUrl = null,
    memberUrl = null,
    otherCandidates = [],
  }: {
    householdId: number | string;
    base: RecipeExtraction;
    followUp: FollowUp;
    pickedUrl?: string | null;
    /** A website or recipe link the member entered for this draft. */
    memberUrl?: string | null;
    otherCandidates?: { url: string; title: string }[];
  },
  deps: LinkSearchDeps = {},
): Promise<{ extraction: RecipeExtraction; linkSearch: LinkSearchData }> {
  const started = Date.now();
  const budget = createFetchBudget({
    fetch: deps.fetch,
    maxFetches: deps.maxFetches,
    timeLimitMs: deps.timeLimitMs,
  });
  const handle = followUp.handle ? normalizeHandle(followUp.handle) : null;
  const record = (
    state: LinkSearchData["state"],
    message: string,
    extra: Partial<LinkSearchData> = {},
  ): LinkSearchData => ({
    state,
    message,
    site: null,
    handle,
    dishName: followUp.dishName,
    caption: followUp.caption,
    candidates: [],
    rerun: null,
    pickedUrl: null,
    fetches: budget.used,
    durationMs: Date.now() - started,
    ...extra,
  });
  const { followUp: _done, ...settled } = base;
  void _done;

  try {
    const knownWebsite = handle ? await findCreatorWebsite(req, { householdId, handle }) : null;
    const outcome: LinkSearchOutcome = await followCreatorLink(
      {
        caption: followUp.caption,
        dishName: followUp.dishName,
        handle,
        knownWebsite,
        memberUrl,
        pickedUrl,
        otherCandidates,
      },
      budget,
      deps.chooseCandidate ??
        ((input) => chooseRecipeCandidate(input, { timeoutMs: Math.min(15_000, budget.remainingMs()) })),
    );

    // The member's entry is already remembered (as a site).
    if (outcome.website && outcome.website.via !== "memory" && outcome.website.via !== "member" && handle) {
      await rememberCreatorWebsite(req, {
        householdId,
        handle,
        websiteUrl: outcome.website.url,
        learnedFrom: "search",
      });
    }

    let extraction: RecipeExtraction = settled;
    let state = outcome.state;

    if (outcome.page && (state === "found" || state === "paywalled")) {
      const site = await extractFetchedPage(
        {
          html: outcome.page.html,
          finalUrl: outcome.page.finalUrl,
          contentType: outcome.page.contentType,
        },
        deps.classify ?? classifyWithModel,
      );
      if (site.access === "paywalled") {
        state = "paywalled";
        extraction = mergePaywalled(settled, site, outcome.page.url);
      } else if (hasRecipeContent(site.content)) {
        extraction = mergeFound(settled, site, outcome.page.url);
      } else {
        // The page named the dish but held nothing to cook from.
        state = "notFound";
      }
    }

    return {
      extraction,
      linkSearch: record(state, linkSearchMessage({ ...outcome, state }, { handle, dishName: followUp.dishName }), {
        site: outcome.site,
        candidates: outcome.candidates,
      }),
    };
  } catch (error) {
    req.payload.logger.warn({ err: error, msg: "Capture link search failed." });
    return { extraction: settled, linkSearch: record("failed", LINK_SEARCH_FAILED_MESSAGE) };
  }
}
