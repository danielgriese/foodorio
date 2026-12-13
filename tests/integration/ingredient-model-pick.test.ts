import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  completeDraftExtraction,
  confirmCapture,
  configureCaptureExtraction,
  submitCapture,
} from "../../src/capture/capture-drafts";
import { createManualRecipe } from "../../src/capture/capture-inputs";
import { pickCaptureIngredients } from "../../src/capture/capture-ingredient-pick";
import type { RecipeExtraction } from "../../src/extraction";
import type { CatalogIngredient, IngredientCatalog } from "../../src/ingredients/catalog";
import { CATALOG, UNKNOWN_ITALIAN_KEYS } from "../../src/ingredients/catalog-data";
import { loadIngredientCatalog, syncIngredientCatalog } from "../../src/ingredients/catalog";
import { buildIngredientIndex, mapIngredientName } from "../../src/ingredients/ingredient-mapping";
import {
  type IngredientPickDeps,
  type ModelPickAnswer,
  mapRowsWithModelPick,
  pickOutcome,
  SYSTEM_PROMPT,
} from "../../src/ingredients/ingredient-model-pick";
import { suggestRecipeIngredients } from "../../src/ingredients/ingredient-suggestions";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { parseIngredientLine } from "../../src/recipes/ingredient-parser";
import { normalizeRecipeContent } from "../../src/recipes/recipe-content";

type Answer = { key: string | null; confidence: "high" | "low" };

/**
 * The fake model at the module seam: answers by the line's name as the
 * prompt lists it ("3. cipolla — 1 cipolla"). Records each call's lines.
 */
function fakeModel(answers: Record<string, Answer>, options: { fail?: boolean } = {}) {
  const calls: string[][] = [];
  const logs: string[] = [];
  const deps: IngredientPickDeps = {
    configured: true,
    modelId: "fake-model",
    now: () => 0,
    log: (line) => logs.push(line),
    callModel: async ({ prompt, system }) => {
      expect(system).toBe(SYSTEM_PROMPT);
      const lines = prompt
        .split("Lines (number. ingredient name — full line):\n")[1]
        .split("\n")
        .map((line) => line.match(/^(\d+)\. (.*) — /)!)
        .map((match) => ({ line: Number(match[1]), name: match[2] }));
      calls.push(lines.map((line) => line.name));

      if (options.fail) {
        throw new Error("503 high demand");
      }

      const output: ModelPickAnswer = {
        picks: lines.map(({ line, name }) => ({
          line,
          ...(answers[name] ?? { key: null, confidence: "high" as const }),
        })),
      };
      return { output, usage: { inputTokens: 4000, outputTokens: 80 } };
    },
  };

  return { deps, calls, logs };
}

const OFF: IngredientPickDeps = {
  configured: false,
  modelId: "fake-model",
  now: () => 0,
  log: () => undefined,
  callModel: async () => {
    throw new Error("The model must not be called when the feature is off.");
  },
};

/** The seed catalog in memory, with the key as the Ingredient id. */
const seedCatalog: IngredientCatalog = {
  index: buildIngredientIndex(
    CATALOG.map((entry) => ({ id: entry.key, names: [...entry.de, ...entry.en, ...entry.it] })),
  ),
  byId: new Map(
    CATALOG.map((entry): [string, CatalogIngredient] => [
      entry.key,
      {
        id: entry.key,
        key: entry.key,
        labelDe: entry.de[0],
        labelEn: entry.en[0],
        category: entry.category,
        names: [...entry.de, ...entry.en, ...entry.it],
      },
    ]),
  ),
  resolve: (id) => id,
};

const rowsOf = (lines: string[]) =>
  normalizeRecipeContent({ title: "x", ingredients: lines.map((original) => ({ original })) })
    .ingredients;

describe("pickOutcome: the confidence rule", () => {
  const byKey = new Map([...seedCatalog.byId.values()].map((ingredient) => [ingredient.key, ingredient]));

  it("maps high, suggests low, and keeps none and unknown keys unmapped", () => {
    expect(pickOutcome({ key: "onion", confidence: "high" }, byKey)).toMatchObject({
      kind: "map",
      ingredient: { key: "onion" },
    });
    expect(pickOutcome({ key: "onion", confidence: "low" }, byKey)).toMatchObject({
      kind: "suggest",
      ingredient: { key: "onion" },
    });
    expect(pickOutcome({ key: null, confidence: "high" }, byKey)).toEqual({ kind: "none" });
    expect(pickOutcome({ key: "guanciale", confidence: "high" }, byKey)).toEqual({ kind: "none" });
  });

  it("tells the model that none is right for a food the catalog lacks", () => {
    expect(SYSTEM_PROMPT).toContain("guanciale is not pancetta");
    expect(SYSTEM_PROMPT).toMatch(/null is the right answer when the catalog does not hold that food/);
  });
});

describe("mapRowsWithModelPick", () => {
  it("maps a confident pick, suggests an unsure one, and leaves none unmapped", async () => {
    const model = fakeModel({
      "Schalottenzwiebel": { key: "shallot", confidence: "high" },
      "Kraut": { key: "cabbage", confidence: "low" },
      "Guanciale": { key: null, confidence: "high" },
    });
    const result = await mapRowsWithModelPick(
      rowsOf(["2 Schalottenzwiebel", "1 Kraut", "200 g Guanciale"]),
      seedCatalog,
      model.deps,
    );

    expect(result.rows.map((row) => [row.ingredient, row.ingredientSource])).toEqual([
      ["shallot", "auto"],
      [null, null],
      [null, null],
    ]);
    expect(result.suggestions).toMatchObject([
      { position: 1, original: "1 Kraut", ingredient: { key: "cabbage" } },
    ]);
    expect(result).toMatchObject({ exact: 0, model: 1, status: "picked" });
    expect(model.calls).toHaveLength(1);
    expect(model.logs).toEqual([
      "[ingredient-pick] model=fake-model lines=3 ms=0 result=picked mapped=1 suggested=1 none=1 dropped=0 inputTokens=4000 outputTokens=80",
    ]);
  });

  it("drops a key that is not in the catalog", async () => {
    const model = fakeModel({ Guanciale: { key: "guanciale", confidence: "high" } });
    const result = await mapRowsWithModelPick(rowsOf(["200 g Guanciale"]), seedCatalog, model.deps);

    expect(result.rows[0]).toMatchObject({ ingredient: null });
    expect(result.suggestions).toEqual([]);
    expect(model.logs[0]).toContain("dropped=1");
  });

  it("runs the exact mapping first and sends only what it leaves", async () => {
    const model = fakeModel({ Schalottenzwiebel: { key: "shallot", confidence: "high" } });
    const result = await mapRowsWithModelPick(
      [
        ...rowsOf(["2 Zwiebeln", "1 Schalottenzwiebel", "1 Schalottenzwiebel, fein"]),
        { original: "1 Knoblauch", name: "Knoblauch", ingredient: null, ingredientSource: "member" as const },
        { original: "Salz", name: "Salz", ingredient: "salt", ingredientSource: "auto" as const },
      ],
      seedCatalog,
      model.deps,
    );

    expect(model.calls).toEqual([["Schalottenzwiebel"]]);
    expect(result.rows.map((row) => row.ingredient)).toEqual([
      "onion",
      "shallot",
      "shallot",
      null,
      "salt",
    ]);
    expect(result.rows[3].ingredientSource).toBe("member");
    expect(result).toMatchObject({ exact: 1, model: 2 });
  });

  it("makes no model call when the exact mapping maps every line", async () => {
    const model = fakeModel({});
    const result = await mapRowsWithModelPick(rowsOf(["2 Zwiebeln", "1 cipolla"]), seedCatalog, model.deps);

    expect(model.calls).toEqual([]);
    expect(result).toMatchObject({ exact: 2, model: 0, status: "nothingToPick" });
  });

  it("runs only the exact mapping when the feature is off", async () => {
    const result = await mapRowsWithModelPick(rowsOf(["2 Zwiebeln", "1 Schalottenzwiebel"]), seedCatalog, OFF);

    expect(result.rows.map((row) => row.ingredient)).toEqual(["onion", null]);
    expect(result).toMatchObject({ status: "off", suggestions: [] });
  });

  it("keeps the exact mappings when the model call fails", async () => {
    const model = fakeModel({}, { fail: true });
    const result = await mapRowsWithModelPick(rowsOf(["2 Zwiebeln", "1 Schalottenzwiebel"]), seedCatalog, model.deps);

    expect(result.rows.map((row) => row.ingredient)).toEqual(["onion", null]);
    expect(result.status).toBe("failed");
    expect(model.logs[0]).toContain("result=failed error=Error");
  });
});

describe("Italian lines from the study (issue #64)", () => {
  const map = (line: string) => mapIngredientName(seedCatalog.index, parseIngredientLine(line).name);

  it("has Italian names only for catalog keys", () => {
    expect(UNKNOWN_ITALIAN_KEYS).toEqual([]);
  });

  it("maps four of the five failing lines without the model now", () => {
    expect(map("1 cipolla")).toBe("onion");
    expect(map("2 spicchi d'aglio")).toBe("garlic");
    expect(map("3 cucchiai di olio extra vergine di oliva")).toBe("olive-oil");
    expect(map("500 g passata di pomodoro")).toBe("passata");
    expect(map("200 g Guanciale")).toBeNull();
  });

  it("parses Italian units and keeps a food after 'di' distinct", () => {
    expect(parseIngredientLine("3 cucchiai di olio extra vergine di oliva")).toMatchObject({
      quantity: 3,
      unit: "cucchiaio",
      name: "olio extra vergine di oliva",
    });
    expect(parseIngredientLine("2 spicchi d'aglio")).toMatchObject({ quantity: 2, unit: "spicchio", name: "aglio" });
    expect(parseIngredientLine("1 cucchiaino raso di zucchero")).toMatchObject({
      unit: "cucchiaino",
      name: "zucchero",
      qualifiers: "raso",
    });
    expect(parseIngredientLine("un pizzico di sale")).toMatchObject({ quantity: 1, unit: "pizzico", name: "sale" });
    expect(parseIngredientLine("mezzo bicchiere di vino bianco")).toMatchObject({
      quantity: 0.5,
      unit: "bicchiere",
      name: "vino bianco",
    });
    expect(parseIngredientLine("Sale q.b.")).toMatchObject({ name: "Sale", qualifiers: "q.b." });
    expect(map("Sale q.b.")).toBe("salt");
    // "di" is no rule: the head word may name another food.
    expect(map("farina di mandorle")).toBe("ground-almonds");
    expect(map("latte di cocco")).toBe("coconut-milk");
    expect(map("farina di castagne")).toBeNull();
    expect(map("sale e pepe")).toBeNull();
  });

  it("sends only guanciale to the model, which answers none", async () => {
    const model = fakeModel({ Guanciale: { key: null, confidence: "high" } });
    const result = await mapRowsWithModelPick(
      rowsOf([
        "1 cipolla",
        "2 spicchi d'aglio",
        "3 cucchiai di olio extra vergine di oliva",
        "200 g Guanciale",
        "500 g passata di pomodoro",
      ]),
      seedCatalog,
      model.deps,
    );

    expect(model.calls).toEqual([["Guanciale"]]);
    expect(result.rows.map((row) => row.ingredient)).toEqual([
      "onion",
      "garlic",
      "olive-oil",
      null,
      "passata",
    ]);
  });
});

await createPostgresTestDatabase("foodorio_ingredient_pick_test");
process.env.PAYLOAD_SECRET = "ingredient-pick-integration-test-secret";

let payload: Payload;
let alex: TypedUser;

const SEED_KEYS = new Set(["onion", "garlic", "shallot", "cabbage", "pancetta", "olive-oil", "salt"]);

beforeAll(async () => {
  const [{ default: config }, { getPayload }] = await Promise.all([
    import("../../src/payload.config"),
    import("payload"),
  ]);

  payload = await getPayload({ config });
  await payload.create({
    collection: "users",
    data: { email: "operator@example.test", password: "operator-test-password" },
  });
  await provisionTrialHousehold(payload, {
    origin: "http://localhost:3000",
    accessKeys: { alex: "trial-access-alex", sam: "trial-access-sam" },
  });
  await syncIngredientCatalog(
    payload,
    CATALOG.filter((entry) => SEED_KEYS.has(entry.key)),
  );

  const login = await payload.login({
    collection: "product-accesses",
    data: { username: "trial-member-alex-access", password: "trial-access-alex" },
  });

  if (!login.user) {
    throw new Error("Expected Alex's trial access to authenticate.");
  }

  alex = login.user;
  configureCaptureExtraction(async () => undefined);
});

afterAll(async () => {
  await payload?.destroy();
});

const memberReq = () => createLocalReq({ user: alex }, payload);
const trustedReq = () => createLocalReq({}, payload);

const italianExtraction = (): RecipeExtraction => ({
  adapter: "json-ld",
  method: "json-ld",
  warnings: [],
  estimated: [],
  content: normalizeRecipeContent({
    title: "Pasta alla gricia",
    ingredients: [
      { original: "1 cipolla" },
      { original: "2 Schalottenzwiebel" },
      { original: "1 Kraut" },
      { original: "200 g Guanciale" },
    ],
    steps: [{ text: "Cuocere." }],
  }),
});

const answers = {
  Schalottenzwiebel: { key: "shallot", confidence: "high" },
  Kraut: { key: "cabbage", confidence: "low" },
  Guanciale: { key: "pancetta", confidence: "low" },
} satisfies Record<string, Answer>;

async function idOfKey(key: string) {
  const catalog = await loadIngredientCatalog(payload);
  return Number([...catalog.byId.values()].find((ingredient) => ingredient.key === key)!.id);
}

const ingredientIdOf = (value: unknown) =>
  value && typeof value === "object" ? (value as { id: number }).id : (value as number | null);

describe("Capture step", () => {
  it("maps confident picks on the draft, and the confirmation keeps them as auto", async () => {
    const model = fakeModel(answers);
    const extraction = await pickCaptureIngredients(await trustedReq(), italianExtraction(), model.deps);
    const { draftId } = await submitCapture(await memberReq(), "https://example.com/gricia");
    await completeDraftExtraction(await trustedReq(), draftId!, 1, {
      ok: true,
      content: extraction.content,
      imageId: null,
      method: extraction.method,
      warnings: [],
    });
    const draft = await payload.findByID({
      collection: "capture-drafts",
      id: draftId!,
      depth: 0,
      showHiddenFields: true,
    });
    const [onion, shallot] = [await idOfKey("onion"), await idOfKey("shallot")];

    expect(model.calls).toEqual([["Schalottenzwiebel", "Kraut", "Guanciale"]]);
    expect(draft.ingredients?.map((row) => ingredientIdOf(row.ingredient))).toEqual([onion, shallot, null, null]);
    // The Source snapshot keeps Source wording only.
    expect(
      (draft.extracted as { ingredients: { ingredient: unknown }[] }).ingredients.map((row) => row.ingredient),
    ).toEqual([null, null, null, null]);

    // The member edits the shallot line; the edited line maps by alias only.
    const recipe = await confirmCapture(
      await memberReq(),
      draftId!,
      {
        ...extraction.content,
        ingredients: [
          ...extraction.content.ingredients.slice(0, 2).map((row) => ({ ...row, ingredient: null })),
          { original: "1 Kraut, fein" },
          { original: "200 g Guanciale" },
        ],
      },
      { addToTryQueue: false },
    );

    expect(
      recipe.ingredients?.map((row) => [ingredientIdOf(row.ingredient), row.ingredientSource]),
    ).toEqual([
      [onion, "auto"],
      [shallot, "auto"],
      [null, null],
      [null, null],
    ]);
  });

  it("never fails the Capture: a failed call or a broken step keeps the extraction", async () => {
    const failing = fakeModel(answers, { fail: true });
    const failed = await pickCaptureIngredients(await trustedReq(), italianExtraction(), failing.deps);

    expect(failed.content.ingredients.map((row) => row.ingredient)).toEqual([
      await idOfKey("onion"),
      null,
      null,
      null,
    ]);

    const broken = { payload: { find: () => Promise.reject(new Error("db down")) } };
    const unchanged = await pickCaptureIngredients(
      broken as never,
      italianExtraction(),
      fakeModel(answers).deps,
    );
    expect(unchanged).toEqual(italianExtraction());
  });

  it("leaves the draft to the exact mapping at confirmation when the feature is off", async () => {
    const extraction = await pickCaptureIngredients(await trustedReq(), italianExtraction(), OFF);

    expect(extraction).toEqual(italianExtraction());
  });
});

describe("Suggest Ingredients for an existing Recipe", () => {
  it("saves confident picks, returns unsure ones, and leaves none and member decisions alone", async () => {
    const recipe = await createManualRecipe(
      await memberReq(),
      {
        title: "Gricia",
        ingredients: [
          { original: "1 cipolla" },
          { original: "2 Schalottenzwiebel" },
          { original: "1 Kraut" },
          { original: "200 g Guanciale" },
        ],
        steps: [{ text: "Cuocere." }],
      },
      { addToTryQueue: false },
    );
    const model = fakeModel(answers);
    const result = await suggestRecipeIngredients(await memberReq(), recipe.id, model.deps);
    const stored = await payload.findByID({ collection: "recipes", id: recipe.id, depth: 0 });

    // "cipolla" was mapped by alias when the Recipe was written.
    expect(model.calls).toEqual([["Schalottenzwiebel", "Kraut", "Guanciale"]]);
    expect(result).toEqual({
      mapped: 1,
      suggestions: [
        { original: "1 Kraut", ingredient: expect.objectContaining({ label: "Cabbage" }) },
        { original: "200 g Guanciale", ingredient: expect.objectContaining({ label: "Pancetta" }) },
      ],
    });
    expect(stored.ingredients?.map((row) => [ingredientIdOf(row.ingredient), row.ingredientSource])).toEqual([
      [await idOfKey("onion"), "auto"],
      [await idOfKey("shallot"), "auto"],
      [null, null],
      [null, null],
    ]);
  });

  it("is off without the model", async () => {
    const recipe = await createManualRecipe(
      await memberReq(),
      { title: "Off", ingredients: [{ original: "1 Kraut" }], steps: [] },
      { addToTryQueue: false },
    );

    await expect(suggestRecipeIngredients(await memberReq(), recipe.id, OFF)).rejects.toThrow(
      "Ingredient suggestions are off.",
    );
  });
});
