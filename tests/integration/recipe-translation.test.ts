import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  completeDraftExtraction,
  configureCaptureExtraction,
  confirmCapture,
  submitCapture,
  updateRecipeContent,
} from "../../src/capture/capture-drafts";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import type { AppLanguage } from "../../src/recipes/languages";
import { saveSourceUrl } from "../../src/recipes/recipe-library";
import {
  keepsAmounts,
  namesFitLine,
  recipeTranslationView,
  type RecipeTranslationDeps,
  setMemberLanguage,
  type TranslationAnswer,
  type TranslationModelCall,
  translateRecipe,
  translateRecipeRequest,
} from "../../src/recipes/recipe-translation";

await createPostgresTestDatabase("foodorio_translation_test");
process.env.PAYLOAD_SECRET = "ticket-67-integration-test-secret";

let payload: Payload;
let alex: TypedUser;
let sam: TypedUser;
let outsider: TypedUser;

const reqOf = (user: TypedUser) => createLocalReq({ user }, payload);

async function login(username: string, password: string): Promise<TypedUser> {
  const result = await payload.login({
    collection: "product-accesses",
    data: { username, password },
  });

  if (!result.user) {
    throw new Error(`Expected ${username} to authenticate.`);
  }

  return result.user;
}

const ENGLISH_RECIPE = {
  title: "Pancakes",
  description: "Fluffy breakfast pancakes.",
  notes: "Keep warm in the oven.",
  ingredients: [
    { original: "1 1/2 cups flour" },
    { original: "2 eggs" },
    { original: "8 oz milk" },
    { original: "a pinch of salt" },
  ],
  steps: [
    { text: "Whisk flour, eggs and milk." },
    { text: "Rest the batter for 10 minutes." },
    { text: "Fry at 180 °C until golden." },
  ],
};

/** A faithful German answer for ENGLISH_RECIPE. */
const GERMAN_ANSWER: TranslationAnswer = {
  sourceLanguage: "en",
  alreadyInTargetLanguage: false,
  title: "Pfannkuchen",
  description: "Fluffige Frühstückspfannkuchen.",
  notes: "Im Ofen warm halten.",
  ingredients: [
    { heading: null, text: "1 1/2 cups Mehl", name: "Mehl", qualifiers: null },
    { heading: null, text: "2 Eier", name: "Eier", qualifiers: null },
    { heading: null, text: "8 oz Milch", name: "Milch", qualifiers: null },
    { heading: null, text: "eine Prise Salz", name: "Salz", qualifiers: null },
  ],
  steps: [
    { heading: null, text: "Mehl, Eier und Milch verquirlen." },
    { heading: null, text: "Den Teig 10 Minuten ruhen lassen." },
    { heading: null, text: "Bei 180 °C goldbraun backen." },
  ],
};

type FakeModel = RecipeTranslationDeps & { calls: { prompt: string }[]; lines: string[] };

/** The model faked at the module seam. */
function fakeModel(answer: TranslationAnswer | ((prompt: string) => TranslationAnswer), configured = true): FakeModel {
  const calls: { prompt: string }[] = [];
  const lines: string[] = [];
  const callModel: TranslationModelCall = async ({ prompt }) => {
    calls.push({ prompt });
    return {
      output: typeof answer === "function" ? answer(prompt) : structuredClone(answer),
      usage: { inputTokens: 900, outputTokens: 700 },
    };
  };

  return {
    configured,
    modelId: "fake-translation-model",
    callModel,
    log: (line) => lines.push(line),
    now: () => 0,
    calls,
    lines,
  };
}

let urlCount = 0;

async function newRecipe(
  user: TypedUser = alex,
  content: Record<string, unknown> = ENGLISH_RECIPE,
  language: string | null = "en",
) {
  const req = await reqOf(user);
  const stub = await saveSourceUrl(req, `https://recipes.example/translate-${(urlCount += 1)}`);
  const recipe = await updateRecipeContent(req, stub.id, content);

  if (language) {
    await payload.update({ collection: "recipes", id: recipe.id, data: { language } });
  }

  return recipe.id;
}

async function useLanguage(user: TypedUser, language: AppLanguage) {
  await setMemberLanguage(await reqOf(user), language);
}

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
  alex = await login("trial-member-alex-access", "trial-access-alex");
  sam = await login("trial-member-sam-access", "trial-access-sam");

  const household = await payload.create({
    collection: "households",
    data: { provisioningKey: "translation-other-household" },
  });
  const membership = await payload.create({
    collection: "household-memberships",
    data: { provisioningKey: "translation-other-robin", household: household.id, displayName: "Robin" },
  });
  await payload.create({
    collection: "product-accesses",
    data: {
      provisioningKey: "translation-other-robin-access",
      accessKey: "translation-other-robin-key",
      username: "translation-robin-access",
      password: "translation-access-robin",
      membership: membership.id,
    },
  });
  outsider = await login("translation-robin-access", "translation-access-robin");
  configureCaptureExtraction(async () => undefined);
});

afterAll(async () => {
  await payload?.destroy();
});

describe("member language setting", () => {
  it("defaults to German and is changed per member", async () => {
    const recipeId = await newRecipe();
    expect((await recipeTranslationView(await reqOf(sam), recipeId)).memberLanguage).toBe("de");

    await useLanguage(sam, "en");
    expect((await recipeTranslationView(await reqOf(sam), recipeId)).memberLanguage).toBe("en");
    // Alex keeps their own setting.
    expect((await recipeTranslationView(await reqOf(alex), recipeId)).memberLanguage).toBe("de");

    await expect(setMemberLanguage(await reqOf(sam), "fr")).rejects.toThrow("Choose German or English.");
    await useLanguage(sam, "de");
  });
});

describe("the Recipe's language at Capture", () => {
  it("stores the language the extraction read", async () => {
    const { draftId } = await submitCapture(await reqOf(alex), "https://recipes.example/translate-capture");
    await completeDraftExtraction(await createLocalReq({}, payload), draftId!, 1, {
      ok: true,
      content: ENGLISH_RECIPE,
      imageId: null,
      method: "model-assisted",
      warnings: [],
      language: "it",
    });

    const recipe = await confirmCapture(await reqOf(alex), draftId!, ENGLISH_RECIPE, { addToTryQueue: true });

    expect(recipe.language).toBe("it");
    expect((await recipeTranslationView(await reqOf(alex), recipe.id, fakeModel(GERMAN_ANSWER))).recipeLanguage).toBe("it");
  });
});

describe("translate on request", () => {
  it("translates, stores, and reuses the translation for the other member", async () => {
    const recipeId = await newRecipe();
    const model = fakeModel(GERMAN_ANSWER);

    const before = await recipeTranslationView(await reqOf(alex), recipeId, model);
    expect(before).toMatchObject({ memberLanguage: "de", recipeLanguage: "en", canTranslate: true, translation: null });

    const outcome = await translateRecipe(await reqOf(alex), { recipeId }, model);
    expect(outcome.status).toBe("translated");
    expect(model.calls).toHaveLength(1);
    expect(model.calls[0].prompt).toContain("1 1/2 cups flour");
    expect(model.lines[0]).toMatch(/^\[recipe-translation\] model=fake-translation-model recipe=\d+ from=en to=de .*result=translated .*inputTokens=900 outputTokens=700$/);
    expect(model.lines[0]).not.toContain("flour");

    const view = outcome.status === "translated" ? outcome.view : null;
    expect(view).toMatchObject({ canTranslate: false, stale: false });
    expect(view?.translation).toMatchObject({
      language: "de",
      sourceLanguage: "en",
      title: "Pfannkuchen",
      description: "Fluffige Frühstückspfannkuchen.",
      notes: "Im Ofen warm halten.",
    });
    expect(view?.translation?.ingredients.map((row) => row.text)).toEqual([
      "1 1/2 cups Mehl",
      "2 Eier",
      "8 oz Milch",
      "eine Prise Salz",
    ]);
    expect(view?.translation?.steps[2].text).toBe("Bei 180 °C goldbraun backen.");

    // The other member sees the stored translation; no new call.
    const samView = await recipeTranslationView(await reqOf(sam), recipeId, model);
    expect(samView.translation?.title).toBe("Pfannkuchen");
    expect(samView.canTranslate).toBe(false);
    const again = await translateRecipe(await reqOf(sam), { recipeId }, model);
    expect(again.status).toBe("reused");
    expect(model.calls).toHaveLength(1);

    // The Recipe keeps its original text.
    const recipe = await payload.findByID({ collection: "recipes", id: recipeId, depth: 0 });
    expect(recipe.title).toBe("Pancakes");
    expect(recipe.steps?.[0].text).toBe("Whisk flour, eggs and milk.");
  });

  it("keeps the original line when the translation changed an amount or a unit", async () => {
    const recipeId = await newRecipe();
    const model = fakeModel({
      ...GERMAN_ANSWER,
      ingredients: [
        { heading: null, text: "190 g Mehl", name: "Mehl", qualifiers: null },
        { heading: null, text: "2 Eier", name: "Eier", qualifiers: null },
        { heading: null, text: "8 Unzen Milch", name: "Milch", qualifiers: null },
        { heading: null, text: "eine Prise Salz", name: "Salz", qualifiers: null },
      ],
      steps: [
        { heading: null, text: "Mehl, Eier und Milch verquirlen." },
        { heading: null, text: "Den Teig eine Viertelstunde ruhen lassen." },
        { heading: null, text: "Bei 180 °C goldbraun backen." },
      ],
    });

    const outcome = await translateRecipe(await reqOf(alex), { recipeId }, model);
    expect(outcome.status).toBe("translated");
    const translation = outcome.status === "translated" ? outcome.view.translation : null;

    expect(translation?.ingredients.map(({ text, keptOriginal }) => [text, keptOriginal])).toEqual([
      ["1 1/2 cups flour", true],
      ["2 Eier", false],
      ["8 oz milk", true],
      ["eine Prise Salz", false],
    ]);
    expect(translation?.steps[1]).toMatchObject({ text: "Rest the batter for 10 minutes.", keptOriginal: true });
    expect(model.lines[0]).toContain("keptOriginal=3");
  });

  it("checks numbers as written, as often as written", () => {
    expect(keepsAmounts("1 1/2 cups flour", "1 1/2 cups Mehl", "cups")).toBe(true);
    expect(keepsAmounts("1,5 EL Öl", "1,5 EL oil")).toBe(true);
    expect(keepsAmounts("1,5 EL Öl", "1.5 tbsp oil")).toBe(false);
    expect(keepsAmounts("½ TL Salz", "½ tsp salt")).toBe(true);
    expect(keepsAmounts("2-3 Tomaten", "2–3 tomatoes")).toBe(true);
    expect(keepsAmounts("2 x 2 cm", "2 cm")).toBe(false);
    expect(keepsAmounts("2 cups milk", "2 Tassen Milch", "cups")).toBe(false);
  });

  it("splits a translated line into name and amount only when nothing else is lost", () => {
    const row = (original: string, name: string | null, qualifiers: string | null = null) => ({
      original,
      name,
      qualifiers,
    });
    const out = (text: string, name: string | null, qualifiers: string | null = null) => ({ text, name, qualifiers });

    expect(namesFitLine(row("2 cups all-purpose flour", "all-purpose flour"), out("2 cups Weizenmehl", "Weizenmehl"))).toBe(true);
    expect(namesFitLine(row("320 g di riso Carnaroli", "di riso Carnaroli"), out("320 g Carnaroli-Reis", "Carnaroli-Reis"))).toBe(true);
    expect(
      namesFitLine(row("4 oz butter, melted", "butter", "melted"), out("4 oz Butter, geschmolzen", "Butter", "geschmolzen")),
    ).toBe(true);
    // The parser left the measure word in the name; the translated name dropped it.
    expect(
      namesFitLine(
        row("2 cucchiai di olio extravergine d'oliva", "cucchiai di olio extravergine d'oliva"),
        out("2 EL natives Olivenöl extra", "natives Olivenöl extra"),
      ),
    ).toBe(false);
    expect(namesFitLine(row("2 Eier", null), out("2 eggs", "eggs"))).toBe(false);
  });

  it("offers no action when the Recipe is in the member's language", async () => {
    const recipeId = await newRecipe(alex, { ...ENGLISH_RECIPE, title: "Kartoffelsalat" }, "de");
    const model = fakeModel(GERMAN_ANSWER);

    const view = await recipeTranslationView(await reqOf(alex), recipeId, model);
    expect(view).toMatchObject({ recipeLanguage: "de", canTranslate: false, translation: null });
    expect((await translateRecipe(await reqOf(alex), { recipeId }, model)).status).toBe("sameLanguage");
    expect(model.calls).toHaveLength(0);
  });

  it("detects the language of an older Recipe at the first request", async () => {
    const english = await newRecipe(alex, ENGLISH_RECIPE, null);
    const model = fakeModel(GERMAN_ANSWER);

    expect((await recipeTranslationView(await reqOf(alex), english, model)).canTranslate).toBe(true);
    expect((await translateRecipe(await reqOf(alex), { recipeId: english }, model)).status).toBe("translated");
    expect((await payload.findByID({ collection: "recipes", id: english, depth: 0 })).language).toBe("en");

    // A German Recipe without a language: the model says so, nothing is stored but the language.
    const german = await newRecipe(alex, { ...ENGLISH_RECIPE, title: "Pfannkuchen" }, null);
    const same = fakeModel({ ...GERMAN_ANSWER, sourceLanguage: "de", alreadyInTargetLanguage: true, ingredients: [], steps: [] });
    const outcome = await translateRecipe(await reqOf(alex), { recipeId: german }, same);
    expect(outcome.status).toBe("sameLanguage");
    expect(outcome.status === "sameLanguage" ? outcome.view : null).toMatchObject({
      recipeLanguage: "de",
      canTranslate: false,
      translation: null,
    });
    expect(await payload.count({ collection: "recipe-translations", where: { recipe: { equals: german } } })).toEqual({
      totalDocs: 0,
    });
  });

  it("marks the translation stale when the original text is edited", async () => {
    const recipeId = await newRecipe();
    const model = fakeModel(GERMAN_ANSWER);
    await translateRecipe(await reqOf(alex), { recipeId }, model);

    await updateRecipeContent(await reqOf(sam), recipeId, {
      ...ENGLISH_RECIPE,
      steps: [...ENGLISH_RECIPE.steps.slice(0, 2), { text: "Fry at 170 °C until golden." }],
    });

    const stale = await recipeTranslationView(await reqOf(alex), recipeId, model);
    expect(stale).toMatchObject({ stale: true, canTranslate: true });
    expect(stale.translation?.title).toBe("Pfannkuchen");

    const fresh = fakeModel({
      ...GERMAN_ANSWER,
      steps: [...GERMAN_ANSWER.steps.slice(0, 2), { heading: null, text: "Bei 170 °C goldbraun backen." }],
    });
    expect((await translateRecipe(await reqOf(alex), { recipeId }, fresh)).status).toBe("translated");
    const view = await recipeTranslationView(await reqOf(alex), recipeId, fresh);
    expect(view).toMatchObject({ stale: false, canTranslate: false });
    expect(view.translation?.steps[2].text).toBe("Bei 170 °C goldbraun backen.");
    expect(await payload.count({ collection: "recipe-translations", where: { recipe: { equals: recipeId } } })).toEqual({
      totalDocs: 1,
    });
  });

  it("translates into each member's language separately", async () => {
    const recipeId = await newRecipe(alex, { ...ENGLISH_RECIPE, title: "Spaghetti al pomodoro" }, "it");
    await useLanguage(sam, "en");
    const english = fakeModel({ ...GERMAN_ANSWER, sourceLanguage: "it", title: "Spaghetti with tomato" });
    const german = fakeModel({ ...GERMAN_ANSWER, sourceLanguage: "it", title: "Spaghetti mit Tomaten" });

    await translateRecipe(await reqOf(sam), { recipeId }, english);
    await translateRecipe(await reqOf(alex), { recipeId }, german);

    expect((await recipeTranslationView(await reqOf(sam), recipeId)).translation?.title).toBe("Spaghetti with tomato");
    expect((await recipeTranslationView(await reqOf(alex), recipeId)).translation?.title).toBe("Spaghetti mit Tomaten");
    await useLanguage(sam, "de");
  });

  it("keeps nothing when the rows do not line up, and reports a failure", async () => {
    const recipeId = await newRecipe();
    const model = fakeModel({ ...GERMAN_ANSWER, steps: GERMAN_ANSWER.steps.slice(0, 2) });

    expect(await translateRecipe(await reqOf(alex), { recipeId }, model)).toEqual({
      status: "failed",
      error: "RowCountMismatch",
    });
    await expect(translateRecipeRequest(await reqOf(alex), recipeId, model)).rejects.toThrow(
      "The translation did not work. Try again.",
    );
    expect((await recipeTranslationView(await reqOf(alex), recipeId, model)).translation).toBeNull();
  });

  it("offers nothing for a link-only Recipe", async () => {
    const stub = await saveSourceUrl(await reqOf(alex), "https://recipes.example/translate-link-only");
    const model = fakeModel(GERMAN_ANSWER);

    expect((await recipeTranslationView(await reqOf(alex), stub.id, model)).canTranslate).toBe(false);
    expect((await translateRecipe(await reqOf(alex), { recipeId: stub.id }, model)).status).toBe("nothingToTranslate");
    expect(model.calls).toHaveLength(0);
  });
});

describe("feature switch and access", () => {
  it("is off without a model: no action, no call; stored translations still show", async () => {
    const recipeId = await newRecipe();
    await translateRecipe(await reqOf(alex), { recipeId }, fakeModel(GERMAN_ANSWER));
    const other = await newRecipe();
    const off = fakeModel(GERMAN_ANSWER, false);

    expect((await recipeTranslationView(await reqOf(alex), other, off)).canTranslate).toBe(false);
    expect(await translateRecipe(await reqOf(alex), { recipeId: other }, off)).toEqual({ status: "off" });
    await expect(translateRecipeRequest(await reqOf(alex), other, off)).rejects.toThrow("Translation is off.");
    expect(off.calls).toHaveLength(0);
    expect((await recipeTranslationView(await reqOf(alex), recipeId, off)).translation?.title).toBe("Pfannkuchen");
  });

  it("keeps Recipes and translations inside their Household", async () => {
    const recipeId = await newRecipe();
    const model = fakeModel(GERMAN_ANSWER);
    await translateRecipe(await reqOf(alex), { recipeId }, model);

    await expect(recipeTranslationView(await reqOf(outsider), recipeId, model)).rejects.toThrow();
    await expect(translateRecipe(await reqOf(outsider), { recipeId }, model)).rejects.toThrow();
    expect(model.calls).toHaveLength(1);

    const visible = await payload.find({
      collection: "recipe-translations",
      overrideAccess: false,
      user: outsider,
      depth: 0,
    });
    expect(visible.totalDocs).toBe(0);
    await expect(
      payload.create({
        collection: "recipe-translations",
        overrideAccess: false,
        user: alex,
        data: {
          household: 1,
          recipe: recipeId,
          language: "en",
          key: `${recipeId}:en`,
          title: "Forged",
          sourceHash: "x",
          translatedAt: new Date().toISOString(),
        },
      }),
    ).rejects.toThrow();
  });

  it("needs a signed-in member", async () => {
    const recipeId = await newRecipe();
    const anonymous = await createLocalReq({}, payload);

    await expect(recipeTranslationView(anonymous, recipeId)).rejects.toThrow(
      "An active Household membership is required.",
    );
    await expect(setMemberLanguage(anonymous, "en")).rejects.toThrow(
      "An active Household membership is required.",
    );
  });
});
