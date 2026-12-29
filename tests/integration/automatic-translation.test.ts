import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  completeDraftExtraction,
  configureCaptureExtraction,
  confirmCapture,
  submitCapture,
  updateRecipeContent,
} from "../../src/capture/capture-drafts";
import { createManualRecipe } from "../../src/capture/capture-inputs";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import {
  configureRecipeTranslations,
  finishRecipeTranslations,
  translateStoredRecipes,
} from "../../src/recipes/automatic-translation";
import { APP_LANGUAGES, type AppLanguage } from "../../src/recipes/languages";
import { saveSourceUrl } from "../../src/recipes/recipe-library";
import {
  type RecipeTranslationDeps,
  recipeTranslationView,
  type TranslationAnswer,
  translateStoredRecipe,
} from "../../src/recipes/recipe-translation";
import { translateEveryLanguage } from "../../src/recipes/translate-every-language";

await createPostgresTestDatabase("foodorio_auto_translation_test");
process.env.PAYLOAD_SECRET = "automatic-translation-integration-test-secret";

let payload: Payload;
let alex: TypedUser;
let started: { recipeId: number; queuedAt: string }[] = [];

const memberReq = () => createLocalReq({ user: alex }, payload);
const trustedReq = () => createLocalReq({}, payload);

const CONTENT = {
  title: "Pancakes",
  ingredients: [{ original: "2 eggs" }],
  steps: [{ text: "Fry for 3 minutes." }],
};

/** A model that reads the text as `written` and answers in the target language. */
function fakeModel(written: string, during: () => Promise<void> = async () => {}) {
  const targets: string[] = [];
  const deps: RecipeTranslationDeps = {
    configured: true,
    modelId: "fake-translation-model",
    log: () => undefined,
    now: () => 0,
    callModel: async ({ prompt }) => {
      const target = prompt.match(/^Target language: .* \((\w\w)\)/)![1];
      targets.push(target);
      await during();
      const same = target === written;
      const output: TranslationAnswer = {
        sourceLanguage: written,
        alreadyInTargetLanguage: same,
        title: `Title ${target}`,
        description: null,
        notes: null,
        ingredients: same ? [] : [{ heading: null, text: `2 (${target})`, name: null, qualifiers: null }],
        steps: same ? [] : [{ heading: null, text: `3 (${target})` }],
      };
      return { output, usage: { inputTokens: 1, outputTokens: 1 } };
    },
  };

  return { deps, targets };
}

const translateAll = (recipeId: number, deps: RecipeTranslationDeps) =>
  translateEveryLanguage(APP_LANGUAGES, async (language: AppLanguage) =>
    translateStoredRecipe(await trustedReq(), recipeId, language, deps),
  );

async function newRecipe(language: string | null) {
  const { id } = await createManualRecipe(await memberReq(), CONTENT, { addToTryQueue: false });
  await payload.update({ collection: "recipes", id, data: { language } });
  return id;
}

async function stored(recipeId: number) {
  const found = await payload.find({
    collection: "recipe-translations",
    where: { recipe: { equals: recipeId } },
    sort: "language",
    depth: 0,
  });
  return found.docs.map((doc) => `${doc.language}: ${doc.title}`);
}

const recipeById = (id: number) => payload.findByID({ collection: "recipes", id, depth: 0 });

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
    accessKeys: { alex: "auto-access-alex", sam: "auto-access-sam" },
  });
  const login = await payload.login({
    collection: "product-accesses",
    data: { username: "trial-member-alex-access", password: "auto-access-alex" },
  });
  alex = login.user!;
  configureCaptureExtraction(async () => undefined);
});

beforeEach(() => {
  started = [];
  configureRecipeTranslations(async (recipeId, queuedAt) => {
    started.push({ recipeId, queuedAt });
  });
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "fake-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await payload?.destroy();
});

describe("a save queues the translations", () => {
  it("after a confirmed Capture, a written Recipe, and an edit", async () => {
    const { draftId } = await submitCapture(await memberReq(), "https://recipes.example/auto");
    await completeDraftExtraction(await trustedReq(), draftId!, 1, {
      ok: true,
      content: CONTENT,
      imageId: null,
      method: "model-assisted",
      warnings: [],
      language: "en",
    });
    const captured = await confirmCapture(await memberReq(), draftId!, CONTENT, { addToTryQueue: true });
    const written = await createManualRecipe(await memberReq(), CONTENT, { addToTryQueue: false });
    await updateRecipeContent(await memberReq(), written.id, { ...CONTENT, title: "Crêpes" });

    expect(started.map(({ recipeId }) => recipeId)).toEqual([captured.id, written.id, written.id]);
  });

  it("not for a link-only Recipe, and not without a model", async () => {
    const stub = await saveSourceUrl(await memberReq(), "https://recipes.example/auto-link-only");
    await updateRecipeContent(await memberReq(), stub.id, { title: "Only a link", ingredients: [], steps: [] });
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");
    await createManualRecipe(await memberReq(), CONTENT, { addToTryQueue: false });

    expect(started).toEqual([]);
  });

  it("shows the run as translating until it finishes; an older run does not end a newer one", async () => {
    const { id } = await createManualRecipe(await memberReq(), CONTENT, { addToTryQueue: false });
    const view = async () => recipeTranslationView(await memberReq(), id, { configured: true });
    expect(await view()).toMatchObject({ translating: true, canTranslate: true });

    await finishRecipeTranslations(await trustedReq(), id, "2026-01-01T00:00:00.000Z");
    expect((await view()).translating).toBe(true);

    await finishRecipeTranslations(await trustedReq(), id, started[0].queuedAt);
    expect(await view()).toMatchObject({ translating: false, canTranslate: true });
  });

  it("counts a run that never finished as lost", async () => {
    const { id } = await createManualRecipe(await memberReq(), CONTENT, { addToTryQueue: false });
    await payload.update({
      collection: "recipes",
      id,
      data: { translationQueuedAt: new Date(Date.now() - 6 * 60_000).toISOString() },
    });

    expect(await recipeTranslationView(await memberReq(), id, { configured: true })).toMatchObject({
      translating: false,
      canTranslate: true,
    });
  });

  it("saves the Recipe also when the run cannot start", async () => {
    configureRecipeTranslations(async () => {
      throw new Error("no workflow runtime");
    });
    const { id } = await createManualRecipe(await memberReq(), CONTENT, { addToTryQueue: false });

    expect((await recipeById(id)).translationQueuedAt ?? null).toBeNull();
  });
});

describe("one run translates into every app language", () => {
  it("needs one call for a Recipe in an app language, two for another language", async () => {
    const english = await newRecipe("en");
    const italian = await newRecipe("it");
    const fromEnglish = fakeModel("en");
    const fromItalian = fakeModel("it");
    await translateAll(english, fromEnglish.deps);
    await translateAll(italian, fromItalian.deps);

    expect(fromEnglish.targets).toEqual(["de"]);
    expect(await stored(english)).toEqual(["de: Title de"]);
    expect(fromItalian.targets).toEqual(["de", "en"]);
    expect(await stored(italian)).toEqual(["de: Title de", "en: Title en"]);
  });

  it("detects the language of a written Recipe", async () => {
    const german = await newRecipe(null);
    const model = fakeModel("de");
    await translateAll(german, model.deps);

    expect(model.targets).toEqual(["de", "en"]);
    expect((await recipeById(german)).language).toBe("de");
    expect(await stored(german)).toEqual(["en: Title en"]);
  });

  it.each([
    ["en", "de", ["en: Title en"]],
    ["de", "en", ["de: Title de"]],
  ])("corrects a Recipe stored as %s that is written in %s", async (wrong, actual, translations) => {
    const id = await newRecipe(wrong);
    await translateAll(id, fakeModel(actual).deps);

    expect((await recipeById(id)).language).toBe(actual);
    expect(await stored(id)).toEqual(translations);
  });

  it("stores nothing for a text that was edited during the call", async () => {
    const id = await newRecipe("en");
    const model = fakeModel("en", async () => {
      await payload.update({ collection: "recipes", id, data: { title: "Edited" } });
    });

    expect(await translateStoredRecipe(await trustedReq(), id, "de", model.deps)).toMatchObject({
      status: "failed",
      error: "RecipeChanged",
    });
    expect(await stored(id)).toEqual([]);
    // The retry reads the new text.
    expect((await translateStoredRecipe(await trustedReq(), id, "de", fakeModel("en").deps)).status).toBe("translated");
  });

  it("has nothing to do for a deleted Recipe", async () => {
    const model = fakeModel("en");
    expect((await translateStoredRecipe(await trustedReq(), 999_999, "de", model.deps)).status).toBe("nothingToTranslate");
    expect(model.targets).toEqual([]);
  });
});

describe("recipes:translate", () => {
  it("translates stored Recipes up to the limit, and makes no call when rerun", async () => {
    await payload.delete({ collection: "recipes", where: { id: { exists: true } } });
    await newRecipe("en");
    await newRecipe("it");
    await saveSourceUrl(await memberReq(), "https://recipes.example/auto-backfill-link");

    const first = await translateStoredRecipes(payload, { deps: fakeModel("en").deps, limit: 1 });
    expect(first).toMatchObject({ scanned: 3, skippedNoContent: 1, remaining: 1, failed: 0 });
    await translateStoredRecipes(payload, { deps: fakeModel("it").deps });

    const again = fakeModel("en");
    expect(await translateStoredRecipes(payload, { deps: again.deps })).toMatchObject({
      complete: 2,
      translated: 0,
      remaining: 0,
    });
    expect(again.targets).toEqual([]);
  });
});
