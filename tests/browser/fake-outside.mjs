/**
 * Fakes for the outside services the browser tests reach: Gemini and
 * Instagram. playwright.config.ts preloads this file into the dev server
 * (`NODE_OPTIONS=--import`), so no such call leaves the machine and every
 * answer is deterministic. It replaces `fetch` for these hosts only: the
 * global `fetch` (the AI SDK) and the `fetch` of undici (the public fetch
 * of src/sources/public-fetch.ts). For the second, next.config.ts keeps
 * undici outside the bundle in the browser tests, so the server loads the
 * same module object as this file.
 *
 * Gemini: a `generateContent` call gets an object that fits the requested
 * JSON schema:
 * - A recipe extraction from text: the first line is the title, lines that
 *   start with "- " are ingredients, lines that start with "1." are steps.
 * - A recipe extraction from photos: one fixed recipe.
 * - A Recipe translation: "already in the target language", so the pages
 *   show the original text.
 * - Any other call (estimates, Ingredient pick, …): the emptiest valid
 *   object (null, [], "", false, 0, or the first allowed value).
 *
 * Instagram: the public embed page of the post `INSTAGRAM_POST` (a photo
 * post by @browser.cook with a recipe caption) and its thumbnail, a plain
 * green JPEG. Every other Instagram page answers 404, as a private or
 * deleted post does.
 */
import { createRequire } from "node:module";

const MODEL_HOST = "generativelanguage.googleapis.com";

export const PHOTO_RECIPE = {
  title: "Photo Page Pancakes",
  ingredients: ["250 g flour", "2 eggs", "500 ml milk"],
  steps: ["Whisk everything into a smooth batter.", "Fry thin pancakes in a hot pan."],
};

/** The emptiest value that fits a JSON schema. */
function emptyValue(schema) {
  if (!schema || typeof schema !== "object") return null;
  const variants = schema.anyOf ?? schema.oneOf;
  const types = Array.isArray(schema.type) ? schema.type : [schema.type];
  if (schema.nullable || types.includes("null") || variants?.some((v) => v.type === "null")) {
    return null;
  }
  if (variants) return emptyValue(variants[0]);
  if (schema.enum) return schema.enum[0];
  if (schema.const !== undefined) return schema.const;
  switch (types[0]) {
    case "object":
      return Object.fromEntries(
        Object.entries(schema.properties ?? {}).map(([key, value]) => [key, emptyValue(value)]),
      );
    case "array":
      return [];
    case "string":
      return "";
    case "boolean":
      return false;
    default:
      return 0;
  }
}

function recipeFromText(text) {
  const source = text.split("Source content:\n")[1]?.split("\n\nExtract the recipe.")[0] ?? "";
  const lines = source.split("\n").map((line) => line.trim()).filter(Boolean);

  return {
    title: lines.find((line) => !line.startsWith("- ") && !/^\d+\./.test(line)) ?? null,
    ingredients: lines.filter((line) => line.startsWith("- ")).map((line) => line.slice(2)),
    steps: lines.filter((line) => /^\d+\./.test(line)).map((line) => line.replace(/^\d+\.\s*/, "")),
  };
}

function answer(request) {
  const schema = request.generationConfig?.responseJsonSchema ?? request.generationConfig?.responseSchema;
  const output = emptyValue(schema);
  const properties = schema?.properties ?? {};

  if (properties.alreadyInTargetLanguage) {
    output.alreadyInTargetLanguage = true;
  } else if (properties.ingredients && properties.steps) {
    const parts = (request.contents ?? []).flatMap((content) => content.parts ?? []);
    const hasPhotos = parts.some((part) => part.inlineData || part.fileData);
    const recipe = hasPhotos
      ? PHOTO_RECIPE
      : recipeFromText(parts.map((part) => part.text ?? "").join("\n"));

    Object.assign(output, {
      isRecipe: recipe.ingredients.length > 0 || recipe.steps.length > 0,
      title: recipe.title,
      language: "en",
      ingredients: recipe.ingredients.map((original) => ({
        ...emptyValue(properties.ingredients.items),
        original,
      })),
      steps: recipe.steps.map((text) => ({ ...emptyValue(properties.steps.items), text })),
    });
  }

  return {
    candidates: [
      {
        content: { role: "model", parts: [{ text: JSON.stringify(output) }] },
        finishReason: "STOP",
        index: 0,
      },
    ],
    usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
  };
}

export const INSTAGRAM_POST = "BrowserTestPost";

const INSTAGRAM_EMBED = `<!DOCTYPE html><html><head><title>Instagram</title></head><body>
<div class="Embed" data-media-type="GraphImage">
<div class="Header"><span class="UsernameText">browser.cook</span></div>
<img class="EmbeddedMediaImage" src="https://scontent.cdninstagram.com/v/t51/browser-test.jpg" />
<div class="Caption"><a class="CaptionUsername">browser.cook</a>Insta Lemon Pasta<br>- 200 g pasta<br>- 1 lemon<br>1. Cook the pasta.<br>2. Toss it with lemon juice.<br>#pasta #dinner<div class="CaptionComments">View all 12 comments</div></div>
</div>
<script type="text/javascript">window.__additionalDataLoaded('extra',{"contextJSON":"{\\"context\\": {\\"media\\": {\\"__typename\\": \\"GraphImage\\", \\"is_video\\": false}}}"});</script>
</body></html>`;

async function instagramAnswer(url) {
  if (url.hostname.endsWith("cdninstagram.com")) {
    const { default: sharp } = await import("sharp");
    const jpeg = await sharp({
      create: { width: 1080, height: 1080, channels: 3, background: "#3f8f4f" },
    })
      .jpeg()
      .toBuffer();

    return { status: 200, type: "image/jpeg", body: jpeg };
  }

  if (url.pathname === `/p/${INSTAGRAM_POST}/embed/captioned/`) {
    return { status: 200, type: "text/html; charset=utf-8", body: INSTAGRAM_EMBED };
  }

  return { status: 404, type: "text/html", body: "Not found" };
}

function urlOf(input) {
  try {
    return new URL(typeof input === "string" ? input : (input.url ?? String(input)));
  } catch {
    return null;
  }
}

/** The fake answer for a request to an outside service; null for every other request. */
async function outsideAnswer(input, init) {
  const url = urlOf(input);

  if (url && /(^|\.)(instagram\.com|cdninstagram\.com)$/.test(url.hostname)) {
    return instagramAnswer(url);
  }

  if (url?.hostname !== MODEL_HOST) {
    return null;
  }

  const body = typeof init?.body === "string" ? init.body : await new Request(input, init).text();

  return { status: 200, type: "application/json", body: JSON.stringify(answer(JSON.parse(body || "{}"))) };
}

function withFakes(realFetch, ResponseClass) {
  return async (input, init) => {
    const fake = await outsideAnswer(input, init);

    return fake
      ? new ResponseClass(fake.body, { status: fake.status, headers: { "content-type": fake.type } })
      : realFetch(input, init);
  };
}

globalThis.fetch = withFakes(globalThis.fetch, Response);

const undici = createRequire(import.meta.url)("undici");
undici.fetch = withFakes(undici.fetch, undici.Response);
