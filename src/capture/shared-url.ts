/**
 * Finds the link in text that a phone shares or pastes. Android share sheets
 * have no URL field, so the link often arrives inside `text` ("Look at this
 * https://www.instagram.com/p/abc/"). Pure: no DOM, no I/O.
 */

/** Same cap the bookmarklet applies to URLs. */
export const MAX_SHARED_URL_LENGTH = 2000;

// A URL ends at whitespace, angle brackets, or any straight or curly quote.
const URL_PATTERN = /https?:\/\/[^\s<>"'`\u201c\u201d\u2018\u2019\u00ab\u00bb]+/gi;
// Sentence punctuation that may follow a link in a sentence ("... r123.", "...r123…").
const TRAILING_PUNCTUATION = /[.,;:!?\u2026\u3002\uff0c\u3001]+$/;
const CLOSERS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
// A bare link such as `cookidoo.de/recipes/recipe/de-DE/r59322`: a domain with a path.
const BARE_URL_PATTERN =
  /(?<![\w@./-])(?:www\.)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}\/[^\s<>"'`\u201c\u201d\u2018\u2019\u00ab\u00bb]+/gi;

/** The message for text that holds no link (client field and server). */
export const NO_LINK_MESSAGE =
  "Paste a link that starts with http:// or https://. Foodorio found no link in that text.";

/** Removes trailing punctuation, and a closing bracket that has no opener inside the link. */
function trimTrailing(candidate: string): string {
  let url = candidate;
  for (;;) {
    const last = url.at(-1) ?? "";
    const opener = CLOSERS[last];
    if (opener && url.split(last).length > url.split(opener).length) {
      url = url.slice(0, -1);
    } else if (TRAILING_PUNCTUATION.test(url)) {
      url = url.replace(TRAILING_PUNCTUATION, "");
    } else {
      return url;
    }
  }
}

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
    const candidate = validHttpUrl(trimTrailing(match[0]));
    if (candidate) {
      return candidate;
    }
  }
  return null;
}

/**
 * The link in text a member typed or pasted into a link field (a copied share
 * sentence such as "Look at this recipe: Title https://cookidoo.be/..."). The
 * first http(s) URL wins and the rest of the text is dropped. Only when the
 * text holds no http(s) URL does a bare `domain.tld/path` count; it becomes
 * https. Null if there is no link.
 */
export function extractLinkFromText(text: string | null | undefined): string | null {
  const input = text ?? "";
  const found = extractFirstUrl(input);

  if (found || /https?:\/\//i.test(input)) {
    return found;
  }

  for (const match of input.matchAll(BARE_URL_PATTERN)) {
    const candidate = validHttpUrl(`https://${trimTrailing(match[0])}`);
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
    extractLinkFromText(shared.url) ??
    extractLinkFromText(shared.text) ??
    extractLinkFromText(shared.title)
  );
}

/** Like `extractLinkFromText`, but throws the friendly message when there is no link. */
export function requireLinkFromText(text: string | null | undefined): string {
  const link = extractLinkFromText(text);
  if (!link) {
    throw new Error(NO_LINK_MESSAGE);
  }
  return link;
}
