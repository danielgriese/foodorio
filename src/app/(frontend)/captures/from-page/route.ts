/**
 * Receiver of the "Capture this page" bookmarklet (src/capture/bookmarklet.ts).
 * The bookmarklet form-posts the page the member has open (URL, title,
 * size-capped HTML) to this route. A cross-site POST carries
 * no Foodorio cookies, so this route stores nothing: it answers with a
 * confirmation page that, on the member's click, submits the page through
 * the same-origin GraphQL `submitPageCapture` mutation with the member's
 * session, then opens the Capture draft.
 */
const MAX_HTML_CHARS = 2_000_000;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** JSON that is safe inside a <script> element. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function page(body: string, status = 200): Response {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Capture recipe · Foodorio</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:36rem;margin:3rem auto;padding:0 1.25rem;color:#1c1917}button{font:inherit;min-height:2.75rem;padding:0 1.25rem;border-radius:.5rem;border:0;background:#1c1917;color:#fff;cursor:pointer}button:disabled{opacity:.6}.muted{color:#78716c;font-size:.875rem;word-break:break-all}.error{color:#b91c1c}</style></head><body>${body}</body></html>`,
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
<script id="page-data" type="application/json">${scriptJson({ url, html })}</script>
<script>
(function () {
  var button = document.getElementById("capture");
  var status = document.getElementById("status");
  var data = JSON.parse(document.getElementById("page-data").textContent);
  var query = "mutation SubmitPageCapture($url: String!, $html: String!) { submitPageCapture(url: $url, html: $html) { draftId recipeId } }";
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
