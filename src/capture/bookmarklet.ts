/**
 * The "Capture this page" bookmarklet. Run on a recipe page in the member's
 * own browser, it copies the page (head with JSON-LD and Open Graph tags,
 * plus the body without scripts, styles, and media) and form-posts it to
 * Foodorio's /captures/from-page in the same tab. This works for sites that
 * block Foodorio's server and for pages behind the member's own login,
 * without bypassing anything: it is the page the member already sees.
 */
const MAX_HTML_CHARS = 1_900_000;

function captureCurrentPage(origin: string, maxChars: number) {
  const doc = document;
  const copy = doc.documentElement.cloneNode(true) as HTMLElement;
  copy
    .querySelectorAll(
      'script:not([type="application/ld+json"]),style,svg,noscript,iframe,video,audio,canvas,template,link:not([rel="canonical"])',
    )
    .forEach((element) => element.remove());
  const html = `<!doctype html>${copy.outerHTML}`.slice(0, maxChars);
  const form = doc.createElement("form");
  form.method = "POST";
  form.action = `${origin}/captures/from-page`;
  form.target = "_self";
  form.acceptCharset = "UTF-8";
  const field = (name: string, value: string) => {
    const input = doc.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  };
  field("url", location.href);
  field("title", doc.title);
  field("html", html);
  doc.body.appendChild(form);
  form.submit();
  form.remove();
}

/** The `javascript:` URL to save as a bookmark, for this Foodorio origin. */
export function bookmarkletHref(origin: string): string {
  const source = `(${captureCurrentPage.toString()})(${JSON.stringify(origin)},${MAX_HTML_CHARS})`;
  return `javascript:${encodeURIComponent(source.replace(/\s+/g, " "))}`;
}
