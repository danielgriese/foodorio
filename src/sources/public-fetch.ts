import { lookup } from "node:dns/promises";
import type { LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";
import { Agent, fetch } from "undici";
import { memberMessage } from "../i18n/server-messages";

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
    throw new Error(memberMessage("source.fetchNotHttp"));
  }

  const addresses = await lookup(url.hostname, { all: true, verbatim: true });
  const allowPrivateHosts =
    process.env.SOURCE_PROCESSING_ALLOW_PRIVATE_HOSTS === "true";

  if (
    addresses.length === 0 ||
    (!allowPrivateHosts &&
      addresses.some(({ address }) => !isPublicAddress(address)))
  ) {
    throw new Error(memberMessage("source.nonPublic"));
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

type FetchOptions = { accept: string; maxBytes: number; timeoutMs?: number };

/**
 * Opens the response of a public URL: follows redirects, refuses private
 * addresses, and fails on a non-2xx status. The caller reads the body and
 * must call `close()` afterwards.
 */
async function openPublic(
  initialUrl: string,
  { accept, maxBytes, timeoutMs = 15_000 }: FetchOptions,
) {
  let url = new URL(initialUrl);
  // One deadline for the redirects and the body.
  const signal = AbortSignal.timeout(timeoutMs);

  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    const dispatcher = await createDispatcher(url, maxBytes);
    let keepOpen = false;

    try {
      const response = await fetch(url, {
        dispatcher,
        headers: {
          accept,
          "accept-language": "de,en;q=0.8",
          "user-agent": USER_AGENT,
        },
        redirect: "manual",
        signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel();

        if (!location || redirect === MAX_REDIRECTS) {
          throw new Error(memberMessage("source.tooManyRedirects"));
        }

        url = new URL(location, url);
        continue;
      }

      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(memberMessage("source.httpStatus", { status: response.status }));
      }

      keepOpen = true;
      return {
        response,
        finalUrl: url.toString(),
        close: () => dispatcher.close(),
      };
    } finally {
      if (!keepOpen) {
        await dispatcher.close();
      }
    }
  }

  throw new Error(memberMessage("source.tooManyRedirects"));
}

export async function fetchPublic(
  initialUrl: string,
  options: FetchOptions,
): Promise<PublicFetchResult> {
  const { response, finalUrl, close } = await openPublic(initialUrl, options);

  try {
    return {
      body: Buffer.from(await response.arrayBuffer()),
      contentType: response.headers.get("content-type"),
      finalUrl,
    };
  } finally {
    await close();
  }
}

export type PublicStreamResult = {
  body: ReadableStream<Uint8Array>;
  contentType: string | null;
  /** The declared size, when the server sends Content-Length. */
  contentLength: number | null;
  finalUrl: string;
};

/**
 * Like `fetchPublic`, but hands out the body as a stream, so a large file
 * (a video) never sits in memory as a whole. Same address checks,
 * redirects, User-Agent, size cap (`maxBytes`, enforced while reading),
 * and one deadline (`timeoutMs`) for the whole download. The connection
 * closes when the stream ends, fails, or is cancelled.
 */
export async function fetchPublicStream(
  initialUrl: string,
  options: FetchOptions,
): Promise<PublicStreamResult> {
  const { response, finalUrl, close } = await openPublic(initialUrl, options);

  if (!response.body) {
    await close();
    throw new Error(memberMessage("source.noBody"));
  }

  const length = Number(response.headers.get("content-length"));
  const reader = response.body.getReader();
  let closed = false;
  const finish = async () => {
    if (!closed) {
      closed = true;
      await close().catch(() => undefined);
    }
  };

  return {
    body: new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            await finish();
          } else {
            controller.enqueue(value);
          }
        } catch (error) {
          controller.error(error);
          await finish();
        }
      },
      async cancel(reason) {
        await reader.cancel(reason).catch(() => undefined);
        await finish();
      },
    }),
    contentType: response.headers.get("content-type"),
    contentLength: Number.isFinite(length) && length > 0 ? length : null,
    finalUrl,
  };
}
