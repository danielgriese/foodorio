import { memberMessage } from "../i18n/server-messages";

const TRACKING_QUERY_PARAMETERS = new Set([
  "fbclid",
  "gclid",
  "igsh",
  "igshid",
  "mc_cid",
  "mc_eid",
]);

export function normalizeSourceUrl(value: string): string {
  let sourceUrl: URL;

  try {
    sourceUrl = new URL(value.trim());
  } catch {
    throw new Error(memberMessage("source.invalidUrl"));
  }

  if (sourceUrl.protocol !== "http:" && sourceUrl.protocol !== "https:") {
    throw new Error(memberMessage("source.notHttp"));
  }

  sourceUrl.hash = "";
  sourceUrl.username = "";
  sourceUrl.password = "";

  for (const key of [...sourceUrl.searchParams.keys()]) {
    if (
      key.toLowerCase().startsWith("utm_") ||
      TRACKING_QUERY_PARAMETERS.has(key.toLowerCase())
    ) {
      sourceUrl.searchParams.delete(key);
    }
  }

  sourceUrl.searchParams.sort();

  if (sourceUrl.pathname.length > 1) {
    sourceUrl.pathname = sourceUrl.pathname.replace(/\/+$/, "");
  }

  return sourceUrl.toString();
}

export function linkOnlyRecipeTitle(normalizedUrl: string): string {
  const sourceUrl = new URL(normalizedUrl);
  let decodedPath: string;

  try {
    decodedPath = decodeURIComponent(sourceUrl.pathname);
  } catch {
    decodedPath = sourceUrl.pathname;
  }

  const path = decodedPath
    .split("/")
    .filter(Boolean)
    .at(-1)
    ?.replace(/[-_]+/g, " ");

  return path ? `${path} · ${sourceUrl.hostname}` : sourceUrl.hostname;
}
