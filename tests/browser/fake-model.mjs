/**
 * A fake Gemini for the browser tests. playwright.config.ts preloads this
 * file into the dev server (`NODE_OPTIONS=--import`), so no model call
 * leaves the machine and every answer is deterministic.
 *
 * It replaces `fetch` for the Gemini host only and answers a
 * `generateContent` call with an object that fits the requested JSON schema:
 * - A recipe extraction from text: the first line is the title, lines that
 *   start with "- " are ingredients, lines that start with "1." are steps.
 * - A recipe extraction from photos: one fixed recipe.
 * - Any other call (estimates, Ingredient pick, …): the emptiest valid
 *   object (null, [], "", false, 0, or the first allowed value).
 */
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

  if (properties.ingredients && properties.steps) {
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

function hostOf(input) {
  try {
    return new URL(typeof input === "string" ? input : (input.url ?? String(input))).hostname;
  } catch {
    return null;
  }
}

const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  if (hostOf(input) !== MODEL_HOST) {
    return realFetch(input, init);
  }

  const body = typeof init?.body === "string" ? init.body : await new Request(input, init).text();

  return new Response(JSON.stringify(answer(JSON.parse(body || "{}"))), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};
