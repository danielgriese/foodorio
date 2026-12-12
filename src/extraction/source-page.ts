import { fetchPublic } from "../sources/public-fetch";
import type { SourceInput } from "./types";

/**
 * Shared by URL adapters: the Source URL of a link or browser-supplied page,
 * and the page HTML (supplied by the member's browser, or fetched publicly).
 */
export type WebSourceInput = Extract<SourceInput, { kind: "url" | "page" }>;

export function isWebSource(input: SourceInput): input is WebSourceInput {
  return input.kind === "url" || input.kind === "page";
}

export async function readSourcePage(
  input: WebSourceInput,
  { maxBytes }: { maxBytes: number },
): Promise<{ html: string; finalUrl: string; contentType: string | null }> {
  if (input.kind === "page") {
    return { html: input.html, finalUrl: input.normalizedUrl, contentType: "text/html" };
  }

  const page = await fetchPublic(input.normalizedUrl, {
    accept: "text/html,application/xhtml+xml",
    maxBytes,
  });
  return {
    html: page.body.toString("utf8"),
    finalUrl: page.finalUrl,
    contentType: page.contentType,
  };
}
