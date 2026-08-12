import { load } from "cheerio";
import { lookup } from "node:dns/promises";
import type { LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";
import type { PayloadRequest } from "payload";
import { Agent, fetch } from "undici";

import { requireActiveHouseholdMembership } from "../access/household-access";
import type { Recipe } from "../payload-types";

export type SourceProcessingInput = {
  normalizedUrl: string;
  url: string;
};

export interface SourceProcessingAdapter {
  lookupTitle(source: SourceProcessingInput): Promise<string>;
}

export interface SourceProcessing {
  process(req: PayloadRequest, recipeId: number): Promise<Recipe>;
}

const MAX_SOURCE_RESPONSE_BYTES = 1_000_000;
const MAX_SOURCE_REDIRECTS = 5;

function isPublicAddress(address: string): boolean {
  const parsed = ipaddr.process(address);
  return parsed.range() === "unicast";
}

async function createSourceDispatcher(sourceUrl: URL): Promise<Agent> {
  const addresses = await lookup(sourceUrl.hostname, {
    all: true,
    verbatim: true,
  });
  const allowPrivateHosts =
    process.env.SOURCE_PROCESSING_ALLOW_PRIVATE_HOSTS === "true";

  if (
    addresses.length === 0 ||
    (!allowPrivateHosts &&
      addresses.some(({ address }) => !isPublicAddress(address)))
  ) {
    throw new Error("Source resolves to a non-public network address.");
  }

  const pinnedLookup: LookupFunction = (_hostname, options, callback) => {
    if (options.all) {
      callback(null, addresses);
      return;
    }

    const requestedFamily = options.family;
    const selected =
      addresses.find(({ family }) =>
        requestedFamily ? family === requestedFamily : true,
      ) ?? addresses[0];

    callback(null, selected.address, selected.family);
  };

  return new Agent({
    connect: { lookup: pinnedLookup },
    maxResponseSize: MAX_SOURCE_RESPONSE_BYTES,
  });
}

async function loadSourceHtml(initialUrl: string): Promise<string> {
  let sourceUrl = new URL(initialUrl);

  for (let redirect = 0; redirect <= MAX_SOURCE_REDIRECTS; redirect += 1) {
    const dispatcher = await createSourceDispatcher(sourceUrl);

    try {
      const response = await fetch(sourceUrl, {
        dispatcher,
        headers: {
          accept: "text/html,application/xhtml+xml",
          "user-agent": "Foodorio Source title lookup",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(8_000),
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel();

        if (!location || redirect === MAX_SOURCE_REDIRECTS) {
          throw new Error("Source redirected too many times.");
        }

        sourceUrl = new URL(location, sourceUrl);
        continue;
      }

      if (!response.ok) {
        throw new Error(`Source returned HTTP ${response.status}.`);
      }

      return await response.text();
    } finally {
      await dispatcher.close();
    }
  }

  throw new Error("Source redirected too many times.");
}

export const pageTitleSourceProcessingAdapter: SourceProcessingAdapter = {
  async lookupTitle({ normalizedUrl }) {
    const html = await loadSourceHtml(normalizedUrl);
    const decodedTitle = load(html)("title").first().text().replace(/\s+/g, " ").trim();

    if (!decodedTitle) {
      throw new Error("Source page has no title.");
    }

    return decodedTitle;
  },
};

export function createSourceProcessing(
  adapter: SourceProcessingAdapter,
): SourceProcessing {
  return {
    async process(req, recipeId) {
      await requireActiveHouseholdMembership(req);
      const recipe = await req.payload.findByID({
        collection: "recipes",
        id: recipeId,
        depth: 0,
        overrideAccess: false,
        req,
      });
      const sourceId =
        typeof recipe.source === "object" ? recipe.source.id : recipe.source;
      const source = await req.payload.findByID({
        collection: "sources",
        id: sourceId,
        depth: 0,
        overrideAccess: false,
        req,
      });
      let title: string;

      try {
        title = (await adapter.lookupTitle({
          normalizedUrl: source.normalizedUrl,
          url: source.url,
        })).trim();

        if (!title) {
          throw new Error("Source page has no title.");
        }
      } catch {
        return req.payload.update({
          collection: "recipes",
          id: recipe.id,
          data: { titleLookupStatus: "failed" },
          depth: 1,
          overrideAccess: false,
          req,
        });
      }

      return req.payload.update({
        collection: "recipes",
        id: recipe.id,
        data: {
          title,
          titleLookupStatus: "succeeded",
        },
        depth: 1,
        overrideAccess: false,
        req,
      });
    },
  };
}

export const sourceProcessing = createSourceProcessing(
  pageTitleSourceProcessingAdapter,
);
