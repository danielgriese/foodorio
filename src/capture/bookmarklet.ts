/**
 * The "Capture this page" bookmarklet. Run on a recipe page in the member's
 * own browser, it copies the page (head with JSON-LD and Open Graph tags,
 * plus the body without scripts, styles, and media) and form-posts it to
 * Foodorio's /captures/from-page in the same tab, with the recipe image when
 * the browser may read it. This works for sites that
 * block Foodorio's server and for pages behind the member's own login,
 * without bypassing anything: it is the page the member already sees.
 */
import {
  PAGE_HTML_BUDGET_BYTES,
  PAGE_IMAGE_BUDGET_BYTES,
  PAGE_REQUEST_BUDGET_BYTES,
  PAGE_REQUEST_OVERHEAD_BYTES,
} from "./page-capture-budget";

// The function below is serialized into a one-line javascript: URL, so it
// must not contain // comments. It reads the recipe image (JSON-LD Recipe
// image, else Open Graph) where the browser may (CORS), shrinks it to fit the
// image budget (dimensions, then JPEG quality; no image if nothing fits),
// trims the HTML to the HTML budget (JSON-LD scripts are kept whole), and
// posts multipart/form-data. Sizes are real encoded bytes: HTML is measured
// as its JSON-encoded UTF-8 size, which is at least its multipart size.

function captureCurrentPage(
  origin: string,
  budgets: { html: number; image: number; request: number; overhead: number },
) {
  const doc = document;
  const copy = doc.documentElement.cloneNode(true) as HTMLElement;
  copy
    .querySelectorAll(
      'script:not([type="application/ld+json"]),style,svg,noscript,iframe,video,audio,canvas,template,link:not([rel="canonical"])',
    )
    .forEach((element) => element.remove());
  const fullHtml = `<!doctype html>${copy.outerHTML}`;

  const bytes = (text: string) => new Blob([JSON.stringify(text)]).size - 2;
  const trimTo = (text: string, budget: number) => {
    if (budget <= 0) return "";
    if (bytes(text) <= budget) return text;
    let low = 0;
    let high = text.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (bytes(text.slice(0, middle)) <= budget) low = middle;
      else high = middle - 1;
    }
    const last = text.charCodeAt(low - 1);
    return text.slice(0, last >= 0xd800 && last <= 0xdbff ? low - 1 : low);
  };
  const fitHtml = (budget: number) => {
    if (bytes(fullHtml) <= budget) return fullHtml;
    const scripts: string[] = [];
    const rest = fullHtml.replace(
      /<script\b[^>]*type=["']?application\/ld\+json["']?[^>]*>[\s\S]*?<\/script>/gi,
      (match) => {
        scripts.push(match);
        return "";
      },
    );
    let used = 0;
    const kept: string[] = [];
    scripts.forEach((script) => {
      const size = bytes(script);
      if (used + size <= budget) {
        kept.push(script);
        used += size;
      }
    });
    const headEnd = rest.indexOf("</head>");
    const split = headEnd >= 0 ? headEnd : 0;
    const head = trimTo(rest.slice(0, split), budget - used);
    const tail = trimTo(rest.slice(split), budget - used - bytes(head));
    return head + kept.join("") + tail;
  };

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

  const shrink = (bitmap: ImageBitmap): string => {
    const longest = Math.max(bitmap.width, bitmap.height);
    if (!longest) return "";
    const canvas = doc.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return "";
    const edges = [1600, 1280, 1024, 800, 640, 480];
    const qualities = [0.85, 0.7, 0.55, 0.4];
    for (const edge of edges) {
      const scale = Math.min(1, edge / longest);
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of qualities) {
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length <= budgets.image) return dataUrl;
      }
    }
    return "";
  };

  const readImage = (): Promise<string> => {
    if (!imageUrl) return Promise.resolve("");
    const absolute = new URL(imageUrl, location.href).href;
    imageUrl = absolute;
    const timeout = new Promise<string>((resolve) => setTimeout(() => resolve(""), 6000));
    const read = fetch(absolute, { mode: "cors", credentials: "omit" })
      .then((response) => (response.ok ? response.blob() : Promise.reject()))
      .then((blob) => createImageBitmap(blob))
      .then(shrink)
      .catch(() => "");
    return Promise.race([read, timeout]);
  };

  readImage().then((image) => {
    const url = location.href;
    const title = doc.title.slice(0, 300);
    const sentImageUrl = image ? imageUrl.slice(0, 2000) : "";
    const fixed = bytes(url) + bytes(title) + bytes(sentImageUrl) + bytes(image);
    const html = fitHtml(
      Math.min(budgets.html, budgets.request - budgets.overhead - fixed),
    );
    const form = doc.createElement("form");
    form.method = "POST";
    form.enctype = "multipart/form-data";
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
    field("url", url);
    field("title", title);
    field("html", html);
    if (image) {
      field("image", image);
      field("imageUrl", sentImageUrl);
    }
    doc.body.appendChild(form);
    form.submit();
    form.remove();
  });
}

/** The `javascript:` URL to save as a bookmark, for this Foodorio origin. */
export function bookmarkletHref(origin: string): string {
  const budgets = {
    html: PAGE_HTML_BUDGET_BYTES,
    image: PAGE_IMAGE_BUDGET_BYTES,
    request: PAGE_REQUEST_BUDGET_BYTES,
    overhead: PAGE_REQUEST_OVERHEAD_BYTES,
  };
  const source = `(${captureCurrentPage.toString()})(${JSON.stringify(origin)},${JSON.stringify(budgets)})`;
  return `javascript:${encodeURIComponent(source.replace(/\s+/g, " "))}`;
}
