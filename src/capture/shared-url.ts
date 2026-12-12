/**
 * Finds the link in text that a phone shares or pastes. Android share sheets
 * have no URL field, so the link often arrives inside `text` ("Look at this
 * https://www.instagram.com/p/abc/"). Pure: no DOM, no I/O.
 */

/** Same cap the bookmarklet applies to URLs. */
export const MAX_SHARED_URL_LENGTH = 2000;

const URL_PATTERN = /https?:\/\/[^\s<>"'`]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?)\]}>'"]+$/;

function validHttpUrl(candidate: string): string | null {
  if (candidate.length > MAX_SHARED_URL_LENGTH) {
    return null;
  }
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? candidate : null;
  } catch {
    return null;
  }
}

/** The first http(s) URL in `text`, without trailing sentence punctuation; null if none. */
export function extractFirstUrl(text: string | null | undefined): string | null {
  for (const match of (text ?? "").matchAll(URL_PATTERN)) {
    const candidate = validHttpUrl(match[0].replace(TRAILING_PUNCTUATION, ""));
    if (candidate) {
      return candidate;
    }
  }
  return null;
}

/** The link from a Web Share Target request: `url` first, then `text`, then `title`. */
export function extractSharedUrl(shared: {
  url?: string | null;
  text?: string | null;
  title?: string | null;
}): string | null {
  return (
    extractFirstUrl(shared.url) ?? extractFirstUrl(shared.text) ?? extractFirstUrl(shared.title)
  );
}
