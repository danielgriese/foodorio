/**
 * The "Capture this page" bookmarklet. Run on a recipe page in the member's
 * own browser, it copies the page (head with JSON-LD and Open Graph tags,
 * plus the body without scripts, styles, and media) and form-posts it to
 * Foodorio's /captures/from-page in the same tab, with the recipe image when
 * the browser may read it. This works for sites that
 * block Foodorio's server and for pages behind the member's own login,
 * without bypassing anything: it is the page the member already sees.
 */
const MAX_HTML_CHARS = 1_900_000;

// The function below is serialized into a one-line javascript: URL, so it
// must not contain // comments. It reads the recipe image (JSON-LD Recipe
// image, else Open Graph) where the browser may (CORS), shrinks it to a
// modest JPEG, and sends the page without it on any failure.

function captureCurrentPage(origin: string, maxChars: number) {
  const doc = document;
  const copy = doc.documentElement.cloneNode(true) as HTMLElement;
  copy
    .querySelectorAll(
      'script:not([type="application/ld+json"]),style,svg,noscript,iframe,video,audio,canvas,template,link:not([rel="canonical"])',
    )
    .forEach((element) => element.remove());
  const html = `<!doctype html>${copy.outerHTML}`.slice(0, maxChars);

  let imageUrl = "";
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
    if (imageUrl) return;
    try {
      const queue = [JSON.parse(script.textContent || "null")];
      while (queue.length > 0 && !imageUrl) {
        const node = queue.shift();
        if (Array.isArray(node)) {
          queue.push(...node);
        } else if (node && typeof node === "object") {
          const types = [].concat(node["@type"] || []) as string[];
          if (types.indexOf("Recipe") >= 0 && node.image) {
            const image = [].concat(node.image)[0] as unknown;
            imageUrl = typeof image === "string" ? image : (image as { url?: string }).url || "";
          }
          if (node["@graph"]) queue.push(node["@graph"]);
        }
      }
    } catch {
      imageUrl = "";
    }
  });
  if (!imageUrl) {
    const og = doc.querySelector('meta[property="og:image"]');
    imageUrl = (og && og.getAttribute("content")) || "";
  }

  const readImage = (): Promise<string> => {
    if (!imageUrl) return Promise.resolve("");
    const absolute = new URL(imageUrl, location.href).href;
    imageUrl = absolute;
    const timeout = new Promise<string>((resolve) => setTimeout(() => resolve(""), 6000));
    const read = fetch(absolute, { mode: "cors", credentials: "omit" })
      .then((response) => (response.ok ? response.blob() : Promise.reject()))
      .then((blob) => createImageBitmap(blob))
      .then((bitmap) => {
        const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
        const canvas = doc.createElement("canvas");
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        const context = canvas.getContext("2d");
        if (!context) return "";
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL("image/jpeg", 0.85);
      })
      .catch(() => "");
    return Promise.race([read, timeout]);
  };

  readImage().then((image) => {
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
    if (image) {
      field("image", image);
      field("imageUrl", imageUrl);
    }
    doc.body.appendChild(form);
    form.submit();
    form.remove();
  });
}

/** The `javascript:` URL to save as a bookmark, for this Foodorio origin. */
export function bookmarkletHref(origin: string): string {
  const source = `(${captureCurrentPage.toString()})(${JSON.stringify(origin)},${MAX_HTML_CHARS})`;
  return `javascript:${encodeURIComponent(source.replace(/\s+/g, " "))}`;
}
