/**
 * Receiver of the "Capture this page" bookmarklet (src/capture/bookmarklet.ts).
 * The bookmarklet form-posts (multipart/form-data) the page the member has open (URL, title,
 * size-capped HTML) to this route. A cross-site POST carries
 * no Foodorio cookies, so this route stores nothing: it answers with a
 * confirmation page that, on the member's click, submits the page through
 * the same-origin GraphQL `submitPageCapture` mutation with the member's
 * session, then opens the Capture draft.
 */
import { PAGE_HTML_BUDGET_BYTES, PAGE_IMAGE_BUDGET_BYTES } from "@/capture/page-capture-budget";

// Characters never exceed their UTF-8 bytes, so the byte budgets are safe caps.
const MAX_HTML_CHARS = PAGE_HTML_BUDGET_BYTES;
const MAX_IMAGE_CHARS = PAGE_IMAGE_BUDGET_BYTES;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** JSON that is safe inside a <script> element. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/<(?=\/script|!--|script)/gi, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function page(body: string, status = 200): Response {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Capture recipe · Foodorio</title><meta name="theme-color" content="#f8f4ec"><link rel="icon" href="/icons/favicon-32.png"><style>:root{color-scheme:light dark;--bg:#f8f4ec;--fg:#2a211b;--muted:#7a6c61;--card:#fff;--primary:#4f5420;--on-primary:#fff;--error:#c51e21}@media (prefers-color-scheme:dark){:root{--bg:#17120f;--fg:#f3ece4;--muted:#a89a8e;--card:#221b17;--primary:#a3ac69;--on-primary:#1a1d05;--error:#f75d59}}html{background:var(--bg)}body{font:16px/1.5 ui-sans-serif,system-ui,sans-serif;max-width:32rem;margin:2.5rem auto;padding:1.5rem;color:var(--fg);background:var(--card);border-radius:1.5rem;box-shadow:0 1px 2px rgb(0 0 0/.06),0 8px 24px rgb(0 0 0/.06)}h1{font:600 1.75rem/1.2 Georgia,"Times New Roman",serif;margin:0 0 .75rem}button{font:inherit;font-weight:600;width:100%;min-height:3rem;padding:0 1.25rem;border-radius:.75rem;border:0;background:var(--primary);color:var(--on-primary);cursor:pointer}button:disabled{opacity:.6}.muted{color:var(--muted);font-size:.875rem;word-break:break-all}.error{color:var(--error)}a{color:var(--primary)}</style></head><body>${body}</body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return page(`<p class="error">Foodorio received no page. Run the bookmarklet on a recipe page.</p>`, 400);
  }

  const url = String(form.get("url") ?? "");
  const title = String(form.get("title") ?? "").slice(0, 300);
  const html = String(form.get("html") ?? "").slice(0, MAX_HTML_CHARS);
  const rawImage = String(form.get("image") ?? "");
  const image =
    rawImage.startsWith("data:image/") && rawImage.length <= MAX_IMAGE_CHARS ? rawImage : null;
  const imageUrl = image ? String(form.get("imageUrl") ?? "").slice(0, 2000) || null : null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error();
    }
  } catch {
    return page(`<p class="error">The bookmarklet sent no web page address.</p>`, 400);
  }

  return page(`
<h1>Capture this recipe?</h1>
<p><strong>${escapeHtml(title || "Untitled page")}</strong></p>
<p class="muted">${escapeHtml(url)}</p>
<p><button id="capture" type="button">Capture recipe</button></p>
<p id="status" role="status"></p>
${image ? `<p><img id="preview" alt="" style="width:100%;max-height:14rem;object-fit:cover;border-radius:1rem"></p>` : ""}
<script id="page-data" type="application/json">${scriptJson({ url, html, image, imageUrl })}</script>
<script>
(function () {
  var button = document.getElementById("capture");
  var status = document.getElementById("status");
  var data = JSON.parse(document.getElementById("page-data").textContent);
  var preview = document.getElementById("preview");
  if (preview && data.image) { preview.src = data.image; }
  var query = "mutation SubmitPageCapture($url: String!, $html: String!, $image: String, $imageUrl: String) { submitPageCapture(url: $url, html: $html, image: $image, imageUrl: $imageUrl) { draftId recipeId } }";
  button.addEventListener("click", function () {
    button.disabled = true;
    status.className = "";
    status.textContent = "Sending the page to Foodorio…";
    fetch("/api/product-accesses/me", { credentials: "same-origin" })
      .then(function (response) { return response.json(); })
      .then(function (session) {
        if (!session || !session.user) {
          throw new Error("Open Foodorio with your access link in this browser first, then run the bookmarklet again.");
        }
        return fetch("/api/graphql", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query: query, variables: data })
        });
      })
      .then(function (response) { return response.json(); })
      .then(function (result) {
        var submission = result.data && result.data.submitPageCapture;
        if (!submission) {
          var message = (result.errors && result.errors[0] && result.errors[0].message) || "The page could not be captured.";
          throw new Error(message);
        }
        window.location.replace(submission.recipeId ? "/recipes/" + submission.recipeId : "/captures/" + submission.draftId);
      })
      .catch(function (error) {
        button.disabled = false;
        status.className = "error";
        status.textContent = error.message;
      });
  });
})();
</script>`);
}
