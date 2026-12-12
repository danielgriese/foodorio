import { lookup } from "node:dns/promises";
import type { LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";
import { Agent, fetch } from "undici";

/**
 * Fetches a public HTTP(S) resource on behalf of a Household. It refuses
 * private network addresses (SSRF), follows a bounded number of redirects,
 * caps the response size, and times out. Crawler blocking is an ordinary
 * failure: Foodorio never tries to bypass access controls.
 */
export type PublicFetchResult = {
  body: Buffer;
  contentType: string | null;
  finalUrl: string;
};

const MAX_REDIRECTS = 5;
const USER_AGENT = "Mozilla/5.0 (compatible; RecipeCapture/1.0)";

function isPublicAddress(address: string): boolean {
  return ipaddr.process(address).range() === "unicast";
}

async function createDispatcher(url: URL, maxBytes: number): Promise<Agent> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS Sources can be fetched.");
  }

  const addresses = await lookup(url.hostname, { all: true, verbatim: true });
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

    const selected =
      addresses.find(({ family }) =>
        options.family ? family === options.family : true,
      ) ?? addresses[0];

    callback(null, selected.address, selected.family);
  };

  return new Agent({
    connect: { lookup: pinnedLookup },
    maxResponseSize: maxBytes,
  });
}

export async function fetchPublic(
  initialUrl: string,
  {
    accept,
    maxBytes,
    timeoutMs = 15_000,
  }: { accept: string; maxBytes: number; timeoutMs?: number },
): Promise<PublicFetchResult> {
  let url = new URL(initialUrl);

  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    const dispatcher = await createDispatcher(url, maxBytes);

    try {
      const response = await fetch(url, {
        dispatcher,
        headers: {
          accept,
          "accept-language": "de,en;q=0.8",
          "user-agent": USER_AGENT,
        },
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel();

        if (!location || redirect === MAX_REDIRECTS) {
          throw new Error("The Source redirected too many times.");
        }

        url = new URL(location, url);
        continue;
      }

      if (!response.ok) {
        throw new Error(`The Source returned HTTP ${response.status}.`);
      }

      return {
        body: Buffer.from(await response.arrayBuffer()),
        contentType: response.headers.get("content-type"),
        finalUrl: url.toString(),
      };
    } finally {
      await dispatcher.close();
    }
  }

  throw new Error("The Source redirected too many times.");
}
