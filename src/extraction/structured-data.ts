import { load, type CheerioAPI } from "cheerio";

import { formatQuantity } from "../recipes/ingredient-parser";

import type {
  PartialRecipeContent,
  RecipeDiet,
  RecipeIngredientContent,
  RecipeStepContent,
} from "../recipes/recipe-content";
import { courseFromText, cuisineFromText } from "../recipes/recipe-classification";
import { memberMessage } from "../i18n/server-messages";

/**
 * Reads schema.org Recipe data (JSON-LD first, then Microdata) and page
 * metadata (Open Graph, <title>) from one HTML document. Pure: no network.
 */
export type PageMetadata = {
  title: string | null;
  description: string | null;
  imageUrl: string | null;
  siteName: string | null;
};

export type StructuredRecipe = {
  content: PartialRecipeContent;
  method: "json-ld" | "microdata";
  warnings: string[];
};

/**
 * "paywalled": the publisher marks the content as not free
 * (`isAccessibleForFree: false` on any JSON-LD node, also inside `hasPart`).
 * The full Recipe in such JSON-LD is meant for search engines, not for a
 * reader without a subscription.
 */
export type PageAccess = "free" | "paywalled";

export type ParsedRecipePage = {
  recipe: StructuredRecipe | null;
  metadata: PageMetadata;
  access: PageAccess;
};

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };
type JsonObject = { [key: string]: JsonValue };

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asArray(value: JsonValue | undefined): JsonValue[] {
  if (value === undefined || value === null) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}

/** Decodes HTML entities and strips tags that publishers leave in JSON-LD. */
function plainText(value: unknown): string | null {
  if (typeof value === "number") {
    return String(value);
  }

  if (typeof value !== "string") {
    return null;
  }

  const text = /[<&]/.test(value)
    ? load(`<div>${value.replace(/<br\s*\/?>/gi, "\n")}</div>`)("div").text()
    : value;
  const cleaned = text.replace(/[ \t ]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();

  return cleaned || null;
}

function hasType(node: JsonObject, type: string): boolean {
  return asArray(node["@type"]).some(
    (value) =>
      typeof value === "string" &&
      (value === type || value.endsWith(`/${type}`) || value.endsWith(`:${type}`)),
  );
}

function resolveUrl(value: string | null, baseUrl: string): string | null {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value.trim(), baseUrl);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

/** ISO-8601 duration ("PT1H30M", "P0DT0H20M", "PT90M") → whole minutes. */
export function parseIsoDurationMinutes(value: unknown): number | null {
  if (typeof value !== "string") {
    return null;
  }

  const match = value
    .trim()
    .match(
      /^P(?:(\d+(?:[.,]\d+)?)W)?(?:(\d+(?:[.,]\d+)?)D)?(?:T(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i,
    );

  if (!match) {
    return null;
  }

  const [weeks, days, hours, minutes, seconds] = match
    .slice(1)
    .map((part) => (part ? Number(part.replace(",", ".")) : 0));
  const total =
    weeks * 7 * 24 * 60 + days * 24 * 60 + hours * 60 + minutes + seconds / 60;

  return total > 0 ? Math.round(total) : null;
}

/** Collects every node reachable from JSON-LD roots (arrays, @graph, nesting). */
function collectNodes(value: JsonValue, nodes: JsonObject[], depth = 0) {
  if (depth > 8) {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectNodes(item, nodes, depth + 1);
    }
    return;
  }

  if (!isObject(value)) {
    return;
  }

  nodes.push(value);

  for (const [key, child] of Object.entries(value)) {
    if (key === "@graph" || key === "mainEntity" || key === "mainEntityOfPage" || key === "itemListElement" || key === "hasPart") {
      collectNodes(child, nodes, depth + 1);
    }
  }
}

function parseJsonLdBlocks($: CheerioAPI): JsonObject[] {
  const nodes: JsonObject[] = [];

  $('script[type="application/ld+json"]').each((_index, element) => {
    const raw = $(element).text().trim();

    if (!raw) {
      return;
    }

    const candidates = [
      raw,
      // Common publisher mistakes: CDATA wrappers and raw control characters.
      raw.replace(/^\s*\/\/<!\[CDATA\[|\/\/\]\]>\s*$/g, "").replace(/[\u0000-\u001f]+/g, " "),
    ];

    for (const candidate of candidates) {
      try {
        collectNodes(JSON.parse(candidate) as JsonValue, nodes);
        return;
      } catch {
        // Try the next repair.
      }
    }
  });

  return nodes;
}

function pickImage(value: JsonValue | undefined, baseUrl: string): string | null {
  type Candidate = { url: string; area: number; index: number };
  const candidates: Candidate[] = [];

  asArray(value).forEach((item, index) => {
    if (typeof item === "string") {
      candidates.push({ url: item, area: 0, index });
    } else if (isObject(item)) {
      const url = plainText(item.url) ?? plainText(item.contentUrl);
      if (url) {
        const width = Number(item.width) || 0;
        const height = Number(item.height) || 0;
        candidates.push({ url, area: width * height, index });
      }
    }
  });

  // Prefer the largest declared variant; otherwise the first listed image.
  candidates.sort((a, b) => b.area - a.area || a.index - b.index);

  for (const candidate of candidates) {
    const resolved = resolveUrl(candidate.url, baseUrl);
    if (resolved) {
      return resolved;
    }
  }

  return null;
}

function personName(
  value: JsonValue | undefined,
  byId: Map<string, JsonObject>,
): string | null {
  const names = asArray(value).flatMap((item) => {
    const node =
      isObject(item) && !item.name && typeof item["@id"] === "string"
        ? (byId.get(item["@id"]) ?? item)
        : item;
    const name = isObject(node) ? plainText(node.name) : plainText(node);
    return name ? [name] : [];
  });

  return names.length > 0 ? names.join(", ") : null;
}

function splitTextList(value: JsonValue | undefined): string[] {
  return asArray(value).flatMap((item) => {
    const text = plainText(item);
    return text
      ? text
          .split(/[,;]/)
          .map((part) => part.trim())
          .filter(Boolean)
      : [];
  });
}

function parseInstructions(value: JsonValue | undefined): RecipeStepContent[] {
  const steps: RecipeStepContent[] = [];

  function addText(text: string | null, heading: string | null) {
    if (!text) {
      return;
    }

    // A single text block: split into paragraphs or numbered lines.
    const parts = text
      .split(/\n+|(?<=[.!?])\s+(?=\d+\.\s)/)
      .map((part) => part.replace(/^\d+[.)]\s+/, "").trim())
      .filter(Boolean);

    parts.forEach((part, index) => {
      steps.push({ heading: index === 0 ? heading : null, text: part });
    });
  }

  function visit(item: JsonValue, heading: string | null) {
    if (typeof item === "string") {
      addText(plainText(item), heading);
      return;
    }

    if (Array.isArray(item)) {
      let pending = heading;
      for (const child of item) {
        const before = steps.length;
        visit(child, pending);
        if (steps.length > before) {
          pending = null;
        }
      }
      return;
    }

    if (!isObject(item)) {
      return;
    }

    if (hasType(item, "HowToSection") || (item.itemListElement && !item.text)) {
      const sectionName = plainText(item.name);
      visit(asArray(item.itemListElement), sectionName ?? heading);
      return;
    }

    const text = plainText(item.text) ?? plainText(item.description) ?? plainText(item.name);
    const before = steps.length;
    addText(text, heading);
    if (steps.length === before && item.itemListElement) {
      visit(asArray(item.itemListElement), heading);
    }
  }

  visit(asArray(value), null);
  return steps;
}

/**
 * Recipe plugins (WP Recipe Maker and others) wrap notes that already carry
 * parentheses or a leading comma in another pair: "garlic (, minced)",
 * "garam masala ((Note 2))". This undoes only that wrapping; the words
 * themselves stay as the Source wrote them.
 */
export function tidyIngredientLine(line: string): string {
  let text = line
    .replace(/\s+/g, " ")
    .trim()
    // Float noise from CMS exports: "2.3333332538605 cups" -> "2⅓ cups".
    .replace(/\b\d+\.\d{4,}\b/g, (number) => formatQuantity(Number(number)));
  let previous = "";

  while (previous !== text) {
    previous = text;
    text = text
      .replace(/\(\(([^()]*)\)\)/g, "($1)")
      .replace(/\(\s*,\s*/g, "(")
      .replace(/\s+\)/g, ")")
      .replace(/\(\s*\)/g, "")
      .replace(/\s+,/g, ",");
  }

  return text.replace(/\s{2,}/g, " ").trim();
}

function parseIngredients(value: JsonValue | undefined): RecipeIngredientContent[] {
  return asArray(value).flatMap((item) => {
    const text = isObject(item)
      ? plainText(item.name) ?? plainText(item.value)
      : plainText(item);

    return text
      ? text
          .split("\n")
          .map(tidyIngredientLine)
          .filter(Boolean)
          .map((original) => ({ original }))
      : [];
  });
}

function parseYield(value: JsonValue | undefined): {
  servings: number | null;
  yieldText: string | null;
} {
  const texts = asArray(value).flatMap((item) => {
    const text = plainText(item);
    return text ? [text] : [];
  });
  const servingsSource = texts.find((text) => /\d/.test(text));
  const servingsMatch = servingsSource?.match(/\d+/);
  const servings = servingsMatch ? Number(servingsMatch[0]) : null;
  const yieldText =
    texts.find((text) => /[a-zäöü]/i.test(text)) ??
    (texts[0] && !/^\d+$/.test(texts[0]) ? texts[0] : null);

  return {
    servings: servings && servings > 0 && servings < 1000 ? servings : null,
    yieldText: yieldText ?? null,
  };
}

const DIET_PATTERNS: [RegExp, RecipeDiet][] = [
  [/vegan/i, "vegan"],
  [/vegetarian|vegetarisch/i, "vegetarian"],
  [/gluten\s*-?\s*free|glutenfrei/i, "glutenFree"],
  [/lactose\s*-?\s*free|dairy\s*-?\s*free|laktosefrei/i, "dairyFree"],
  [/low\s*-?\s*(carb|calorie)|low\s*-?\s*fat/i, "lowCarb"],
];

function parseDiets(value: JsonValue | undefined, keywords: string[]): RecipeDiet[] {
  const texts = [
    ...asArray(value).flatMap((item) => {
      const text = plainText(item);
      return text ? [text] : [];
    }),
    ...keywords,
  ];
  const diets = new Set<RecipeDiet>();

  for (const text of texts) {
    for (const [pattern, diet] of DIET_PATTERNS) {
      if (pattern.test(text)) {
        diets.add(diet);
      }
    }
  }

  // Vegan implies vegetarian.
  if (diets.has("vegan")) {
    diets.add("vegetarian");
  }

  return [...diets];
}

/**
 * Drops SEO and byline suffixes some sites add to the recipe name:
 * "Kichererbsenragout Rezept", "Apfelkuchen von heresbach", "Pancakes Recipe".
 */
export function tidyRecipeTitle(title: string | null, creatorName: string | null): string | null {
  if (!title) {
    return null;
  }

  let text = title.replace(/\s+/g, " ").trim();

  if (creatorName) {
    const escaped = creatorName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(`\\s+(?:von|by)\\s+${escaped}$`, "i"), "");
  }

  text = text
    .replace(/\s+(?:Rezept|Recipe)(?=\s+[-–|:]\s)/i, "")
    .replace(/\s*[-–|:]?\s*(?:Rezept|Recipe)$/i, "")
    .trim();
  return text || title;
}

function recipeFromNode(
  node: JsonObject,
  baseUrl: string,
  byId: Map<string, JsonObject>,
): PartialRecipeContent {
  const creatorName = personName(node.author, byId);
  const keywords = splitTextList(node.keywords);
  const category = splitTextList(node.recipeCategory);
  const cuisine = splitTextList(node.recipeCuisine);
  const { servings, yieldText } = parseYield(node.recipeYield);

  return {
    title: tidyRecipeTitle(plainText(node.name) ?? plainText(node.headline), creatorName),
    description: plainText(node.description),
    imageUrl: pickImage(node.image ?? node.thumbnailUrl, baseUrl),
    servings,
    yieldText,
    prepTimeMinutes: parseIsoDurationMinutes(node.prepTime),
    cookTimeMinutes: parseIsoDurationMinutes(node.cookTime),
    totalTimeMinutes: parseIsoDurationMinutes(node.totalTime),
    ingredients: parseIngredients(node.recipeIngredient ?? node.ingredients),
    steps: parseInstructions(node.recipeInstructions),
    tags: [...new Set([...category, ...cuisine, ...keywords])]
      .filter((tag) => tag !== creatorName && tag.length <= 40)
      .slice(0, 12),
    // The first category or cuisine that names a preset ("Hauptgericht" -> main).
    course: courseFromText(category),
    cuisine: cuisineFromText(cuisine),
    diets: parseDiets(node.suitableForDiet, keywords),
    creatorName,
    publisher: personName(node.publisher, byId),
  };
}

function microdataRecipe($: CheerioAPI, baseUrl: string): PartialRecipeContent | null {
  const scope = $('[itemtype*="schema.org/Recipe"]').first();

  if (scope.length === 0) {
    return null;
  }

  function propValues(name: string): string[] {
    return scope
      .find(`[itemprop~="${name}"]`)
      .toArray()
      .flatMap((element) => {
        const item = $(element);
        const value =
          item.attr("content") ??
          item.attr("datetime") ??
          (item.is("img") ? item.attr("src") : undefined) ??
          (item.is("a, link") ? item.attr("href") : undefined) ??
          item.text();
        const text = value?.replace(/\s+/g, " ").trim();
        return text ? [text] : [];
      });
  }

  const ingredientValues = [
    ...propValues("recipeIngredient"),
    ...propValues("ingredients"),
  ];
  const instructions = propValues("recipeInstructions");
  const { servings, yieldText } = parseYield(propValues("recipeYield")[0]);

  return {
    title: propValues("name")[0] ?? null,
    description: propValues("description")[0] ?? null,
    imageUrl: resolveUrl(propValues("image")[0] ?? null, baseUrl),
    servings,
    yieldText,
    prepTimeMinutes: parseIsoDurationMinutes(propValues("prepTime")[0]),
    cookTimeMinutes: parseIsoDurationMinutes(propValues("cookTime")[0]),
    totalTimeMinutes: parseIsoDurationMinutes(propValues("totalTime")[0]),
    ingredients: ingredientValues.map((original) => ({ original })),
    steps: instructions.flatMap((text) => parseInstructions(text)),
    tags: splitTextList(propValues("keywords")[0]),
    course: courseFromText(propValues("recipeCategory")),
    cuisine: cuisineFromText(propValues("recipeCuisine")),
    creatorName: propValues("author")[0] ?? null,
  };
}

function readMetadata($: CheerioAPI, baseUrl: string): PageMetadata {
  const meta = (selector: string) =>
    plainText($(selector).first().attr("content") ?? null);

  return {
    title:
      meta('meta[property="og:title"]') ??
      meta('meta[name="twitter:title"]') ??
      plainText($("title").first().text()),
    description:
      meta('meta[property="og:description"]') ?? meta('meta[name="description"]'),
    imageUrl: resolveUrl(
      meta('meta[property="og:image"]') ??
        meta('meta[property="og:image:url"]') ??
        meta('meta[name="twitter:image"]'),
      baseUrl,
    ),
    siteName: meta('meta[property="og:site_name"]'),
  };
}

/** Visible main text for model-assisted extraction (scripts and chrome removed). */
export function readableText(html: string, maxChars = 60_000): string {
  const $ = load(html);
  $("script, style, noscript, svg, iframe, nav, footer, header, form, aside").remove();
  const main = $("main, article, [role=main]").first();
  const text = (main.length > 0 ? main : $("body"))
    .text()
    .replace(/[ \t ]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();

  return text.slice(0, maxChars);
}

function isMarkedNotFree(node: JsonObject): boolean {
  const value = node.isAccessibleForFree;
  return value === false || (typeof value === "string" && /^(false|no|0)$/i.test(value.trim()));
}

export function parseRecipePage(html: string, pageUrl: string): ParsedRecipePage {
  const $ = load(html);
  const metadata = readMetadata($, pageUrl);
  const nodes = parseJsonLdBlocks($);
  const byId = new Map(
    nodes.flatMap((node) =>
      typeof node["@id"] === "string" ? [[node["@id"], node] as const] : [],
    ),
  );
  const recipeNodes = nodes.filter((node) => hasType(node, "Recipe"));
  let recipe: StructuredRecipe | null = null;

  if (recipeNodes.length > 0) {
    // Several Recipe nodes (e.g. related recipes): prefer the richest one.
    const candidates = recipeNodes
      .map((node) => recipeFromNode(node, pageUrl, byId))
      .sort(
        (a, b) =>
          (b.ingredients?.length ?? 0) + (b.steps?.length ?? 0) -
          ((a.ingredients?.length ?? 0) + (a.steps?.length ?? 0)),
      );
    const warnings =
      recipeNodes.length > 1
        ? [memberMessage("capture.severalRecipes")]
        : [];
    recipe = { content: candidates[0], method: "json-ld", warnings };
  } else {
    const microdata = microdataRecipe($, pageUrl);
    if (microdata) {
      recipe = { content: microdata, method: "microdata", warnings: [] };
    }
  }

  if (recipe) {
    recipe.content.title ??= metadata.title;
    recipe.content.imageUrl ??= metadata.imageUrl;
    recipe.content.description ??= metadata.description;
    recipe.content.publisher ??= metadata.siteName;
  }

  return { recipe, metadata, access: nodes.some(isMarkedNotFree) ? "paywalled" : "free" };
}
