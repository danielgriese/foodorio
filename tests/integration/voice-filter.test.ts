import type { Payload, PayloadRequest, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";
import { seedVoiceFilterLibrary } from "../helpers/voice-filter-library";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { createRecipeFolder } from "../../src/recipes/recipe-folders";
import { searchRecipeLibrary } from "../../src/recipes/recipe-library-search";
import { CATALOG } from "../../src/ingredients/catalog-data";
import { loadIngredientCatalog, syncIngredientCatalog } from "../../src/ingredients/catalog";
import type { IngredientPickDeps } from "../../src/ingredients/ingredient-model-pick";
import {
  type VoiceAnswer,
  type VoiceFilterDeps,
  type VoiceModelCall,
  VOICE_FILTER_MESSAGES,
  voiceFilterRequest,
} from "../../src/recipes/voice-filter";
import { VOICE_MAX_AUDIO_BYTES, VOICE_RATE_LIMIT } from "../../src/recipes/voice-filter-limits";
import { resetVoiceFilterRateLimit } from "../../src/recipes/voice-filter-rate-limit";

await createPostgresTestDatabase("foodorio_voice_filter_test");
process.env.PAYLOAD_SECRET = "ticket-63-voice-filter-test-secret";

let payload: Payload;
let alex: TypedUser;
let sam: TypedUser;

const AUDIO = Buffer.from("fake m4a bytes").toString("base64");
const MIME = "audio/mp4;codecs=mp4a.40.2";

const EMPTY_SET = {
  view: null,
  totalTime: null,
  cuisines: [],
  courses: [],
  occasions: [],
  diets: [],
  sources: [],
  tags: [],
};

function answer(overrides: Partial<VoiceAnswer> & { filters?: Partial<VoiceAnswer["filters"]> }): VoiceAnswer {
  return {
    heard: "Zeig mir indische Rezepte",
    understood: true,
    startOver: false,
    text: "",
    ...overrides,
    filters: { ...EMPTY_SET, ...overrides.filters },
  };
}

type Call = Parameters<VoiceModelCall>[0];

/** The model faked at the module seam: returns `output`, records each call and log line. */
function fakeModel(output: VoiceAnswer | (() => never), overrides: Partial<VoiceFilterDeps> = {}) {
  const calls: Call[] = [];
  const logs: string[] = [];
  const deps: VoiceFilterDeps = {
    configured: true,
    modelId: "gemini-test",
    callModel: async (input) => {
      calls.push(input);
      return {
        output: typeof output === "function" ? output() : output,
        usage: { inputTokens: 812, outputTokens: 64 },
      };
    },
    log: (line) => logs.push(line),
    now: () => 1_000 + calls.length * 250,
    ...overrides,
  };
  return { deps, calls, logs };
}

const asAlex = () => createLocalReq({ user: alex }, payload);

async function ask(
  output: VoiceAnswer,
  filters = "",
  req?: PayloadRequest,
): Promise<{ result: Awaited<ReturnType<typeof voiceFilterRequest>>; calls: Call[]; logs: string[] }> {
  const fake = fakeModel(output);
  const result = await voiceFilterRequest(
    req ?? (await asAlex()),
    { audio: AUDIO, mimeType: MIME, filters },
    fake.deps,
  );
  return { result, calls: fake.calls, logs: fake.logs };
}

async function login(username: string, password: string): Promise<TypedUser> {
  const result = await payload.login({ collection: "product-accesses", data: { username, password } });
  if (!result.user) {
    throw new Error(`Expected ${username} to authenticate.`);
  }
  return result.user;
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
  await seedVoiceFilterLibrary(payload, alex);
  await syncIngredientCatalog(
    payload,
    CATALOG.filter((entry) => ["cabbage", "rice-noodles", "soy-sauce", "chickpeas"].includes(entry.key)),
  );
});

afterAll(async () => {
  await payload?.destroy();
});

beforeEach(() => {
  resetVoiceFilterRateLimit();
});

describe("Voice filter: mapping the model answer to the library filters", () => {
  it("maps cuisine, time limit and Source kind, and lists the Household's values for the model", async () => {
    const { result, calls } = await ask(
      answer({
        heard: "Zeig mir indische Rezepte unter fünfzig Minuten von Cookidoo",
        filters: { cuisines: ["indian"], totalTime: "LE45", sources: ["cookidoo"] },
      }),
    );

    expect(result).toEqual({
      status: "applied",
      heard: "Zeig mir indische Rezepte unter fünfzig Minuten von Cookidoo",
      filters: "cuisine=indian&source=cookidoo&time=45",
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.mediaType).toBe("audio/mp4");
    expect(calls[0]!.audio.byteLength).toBe(Buffer.from(AUDIO, "base64").byteLength);
    expect(calls[0]!.prompt).toContain("indian = Indian");
    expect(calls[0]!.prompt).toContain("cookidoo = Cookidoo");
    expect(calls[0]!.prompt).toContain("instagram = Instagram");
    expect(calls[0]!.prompt).toContain("dinnerParty = Dinner party");
    expect(calls[0]!.prompt).toContain("LE45 = ≤ 45 min");
    expect(calls[0]!.prompt).toContain("TRY = Try queue");
    expect(calls[0]!.prompt).not.toContain("japanese");
  });

  it("maps each kind: view, course, Occasion, diet, tag", async () => {
    const { result } = await ask(
      answer({
        filters: {
          view: "TRY",
          courses: ["main"],
          occasions: ["weekday"],
          diets: ["vegetarian"],
          tags: ["curry"],
        },
      }),
    );

    expect(result.filters).toBe(
      "view=try&course=main&occasion=weekday&diet=vegetarian&tag=curry",
    );
  });

  it("accepts a label for a value, ignoring case", async () => {
    const { result } = await ask(answer({ filters: { cuisines: ["Indian"], sources: ["COOKIDOO"] } }));

    expect(result.filters).toBe("cuisine=indian&source=cookidoo");
  });

  it("drops values that the library does not offer", async () => {
    const { result, logs } = await ask(
      answer({
        filters: {
          cuisines: ["klingon", "indian", "japanese"],
          sources: ["tiktok"],
          totalTime: "LE50",
          view: "SECRET",
        },
      }),
    );

    expect(result.filters).toBe("cuisine=indian");
    expect(logs[0]).toContain("dropped=5");
  });

  it("puts words that match no value into the search text", async () => {
    const { result } = await ask(answer({ heard: "Lasagne", text: "Lasagne" }));

    expect(result.filters).toBe("q=Lasagne");
  });

  it("refines the active filters with a follow-up", async () => {
    const { result, calls } = await ask(
      answer({
        heard: "Nur vegetarisch",
        filters: { cuisines: ["indian"], sources: ["cookidoo"], diets: ["vegetarian"] },
      }),
      "cuisine=indian&source=cookidoo&img=1",
    );

    expect(calls[0]!.prompt).toContain('"cuisines":["indian"]');
    expect(calls[0]!.prompt).toContain('"sources":["cookidoo"]');
    // Filters without a voice kind (with image) stay.
    expect(result.filters).toBe("cuisine=indian&diet=vegetarian&source=cookidoo&img=1");
  });

  it("removes one value and keeps the rest", async () => {
    const { result } = await ask(
      answer({ heard: "Remove Cookidoo", filters: { cuisines: ["indian"] } }),
      "cuisine=indian&source=cookidoo&time=45",
    );

    expect(result.filters).toBe("cuisine=indian");
  });

  it("clears all filters, search text and view on start over", async () => {
    const { result } = await ask(
      answer({ heard: "Clear all", startOver: true }),
      "view=favorites&q=curry&cuisine=indian&dish=pasta&img=1&soon=1&sort=title",
    );

    expect(result).toEqual({ status: "applied", heard: "Clear all", filters: "" });
  });

  it("resets the sort when the view changes, as a tap does", async () => {
    const { result } = await ask(
      answer({ filters: { view: "FAVORITES", cuisines: ["indian"] } }),
      "cuisine=indian&sort=title",
    );

    expect(result.filters).toBe("view=favorites&cuisine=indian");
  });

  it("changes nothing when the model understood nothing", async () => {
    const { result } = await ask(
      answer({ heard: "Wie wird das Wetter morgen?", understood: false, filters: {} }),
      "cuisine=indian",
    );

    expect(result).toEqual({
      status: "nothingUnderstood",
      heard: "Wie wird das Wetter morgen?",
      filters: null,
    });
  });

  it("changes nothing when every value was dropped", async () => {
    const { result } = await ask(
      answer({ heard: "Klingon food", filters: { cuisines: ["indian", "klingon"] } }),
      "cuisine=indian",
    );

    expect(result.status).toBe("nothingUnderstood");
    expect(result.filters).toBeNull();
  });

  it("logs one line per call: ms, bytes, result and tokens, no content", async () => {
    const { logs } = await ask(
      answer({ heard: "Zeig mir indische Rezepte", filters: { cuisines: ["indian"] } }),
    );

    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(
      /^\[voice-filter\] model=gemini-test bytes=\d+ ms=\d+ result=applied dropped=0 inputTokens=812 outputTokens=64$/,
    );
    expect(logs[0]).not.toContain("indische");
  });
});

describe("Voice filter: the Recipe folder", () => {
  let kids: number;

  beforeAll(async () => {
    kids = (await createRecipeFolder(await asAlex(), "Kids")).id;
    await createRecipeFolder(await asAlex(), "Party");
  });

  it("lists the Household's folders and sets one ('zeig mir den Kinder-Ordner')", async () => {
    const { result, calls } = await ask(
      answer({ heard: "Zeig mir den Kinder-Ordner", filters: { folder: String(kids) } }),
    );

    expect(calls[0]!.prompt).toContain(`folder: ${kids} = Kids; `);
    expect(calls[0]!.prompt).toContain("= Party");
    expect(result).toEqual({
      status: "applied",
      heard: "Zeig mir den Kinder-Ordner",
      filters: `folder=${kids}`,
    });
  });

  it("accepts the folder name for the value ('show the Kids folder')", async () => {
    const { result } = await ask(
      answer({ heard: "Show the Kids folder", filters: { folder: "kids", cuisines: ["indian"] } }),
    );

    expect(result.filters).toBe(`cuisine=indian&folder=${kids}`);
  });

  it("removes the folder and keeps the other filters ('remove the folder')", async () => {
    const { result, calls } = await ask(
      answer({ heard: "Remove the folder", filters: { folder: null, cuisines: ["indian"] } }),
      `cuisine=indian&folder=${kids}`,
    );

    expect(calls[0]!.prompt).toContain(`"folder":"${kids}"`);
    expect(result.filters).toBe("cuisine=indian");
  });

  it("drops a folder the Household does not have", async () => {
    const { result, logs } = await ask(
      answer({ heard: "Show the Grandma folder", filters: { folder: "Grandma" } }),
      `folder=${kids}`,
    );

    expect(result.status).toBe("nothingUnderstood");
    expect(logs[0]).toContain("dropped=1");
  });
});

describe("Voice filter: spoken foods become Ingredient filters", () => {
  let ids: Record<string, string>;

  beforeAll(async () => {
    const catalog = await loadIngredientCatalog(payload);
    ids = Object.fromEntries(
      [...catalog.byId.values()].map((ingredient) => [ingredient.key, String(ingredient.id)]),
    );
  });

  const params = (filters: string | null) => new URLSearchParams(filters ?? "");

  async function askFoods(output: VoiceAnswer, filters = "", ingredientPick?: IngredientPickDeps) {
    const fake = fakeModel(output, { ingredientPick });
    const result = await voiceFilterRequest(
      await asAlex(),
      { audio: AUDIO, mimeType: MIME, filters },
      fake.deps,
    );
    return { result, calls: fake.calls };
  }

  it("sets three Ingredients for the owner's sentence and leaves the search text empty", async () => {
    const { result } = await askFoods(
      answer({
        heard: "Ich habe Spitzkohl, Reisbandnudeln und Sojasoße",
        // The model may drop the plural ending: "Reisbandnudel".
        foods: { include: ["Spitzkohl", "Reisbandnudel", "Sojasoße"], exclude: [] },
      }),
    );

    expect(params(result.filters).getAll("inc")).toEqual([
      ids["cabbage"],
      ids["rice-noodles"],
      ids["soy-sauce"],
    ]);
    expect(params(result.filters).get("q")).toBeNull();

    // No Recipe uses them, yet the chips get names, not ids.
    const { facets } = await searchRecipeLibrary(
      await asAlex(),
      { view: "all", includeIngredients: params(result.filters).getAll("inc") },
      { limit: 0 },
    );
    expect(
      facets.ingredients.filter((option) => option.value === ids["rice-noodles"]),
    // Alex reads in German (the default member language), so the label is German.
    ).toEqual([{ value: ids["rice-noodles"], label: "Reisnudeln", count: 0 }]);
  });

  it("combines a cuisine, a time limit and a food ('indische Rezepte mit Kichererbsen unter 30 Minuten')", async () => {
    const { result } = await askFoods(
      answer({
        heard: "Indische Rezepte mit Kichererbsen unter 30 Minuten",
        filters: { cuisines: ["indian"], totalTime: "LE30" },
        foods: { include: ["Kichererbsen"], exclude: [] },
      }),
    );

    expect(result.filters).toBe(`cuisine=indian&inc=${ids["chickpeas"]}&time=30`);
  });

  it("puts a food with no Ingredient into the search text, and maps one by a confident pick", async () => {
    const { result } = await askFoods(
      answer({
        heard: "Ich habe Drachenfrucht",
        foods: { include: ["Drachenfrucht"], exclude: [] },
      }),
    );

    expect(result.filters).toBe("q=Drachenfrucht");

    const pickCalls: string[] = [];
    const pick: IngredientPickDeps = {
      configured: true,
      modelId: "fake-pick",
      now: () => 0,
      log: () => undefined,
      callModel: async ({ prompt }) => {
        pickCalls.push(prompt.split("Lines (number. ingredient name — full line):\n")[1]);
        return {
          output: {
            picks: [
              { line: 1, key: "cabbage", confidence: "high" },
              { line: 2, key: "chickpeas", confidence: "low" },
            ],
          },
          usage: { inputTokens: 1, outputTokens: 1 },
        };
      },
    };
    const picked = await askFoods(
      answer({
        heard: "Ich habe Krautkopf und Kichererbsenmehl",
        foods: { include: ["Krautkopf", "Kichererbsenmehl"], exclude: [] },
      }),
      "",
      pick,
    );

    expect(pickCalls).toEqual(["1. Krautkopf — Krautkopf\n2. Kichererbsenmehl — Kichererbsenmehl"]);
    // Only the high-confidence pick counts; the unsure one stays search text.
    expect(params(picked.result.filters).getAll("inc")).toEqual([ids["cabbage"]]);
    expect(params(picked.result.filters).get("q")).toBe("Kichererbsenmehl");
  });

  it("removes one Ingredient and excludes another ('ohne Sojasoße')", async () => {
    const active = `inc=${ids["cabbage"]}&inc=${ids["rice-noodles"]}&inc=${ids["soy-sauce"]}`;
    const { result, calls } = await askFoods(
      answer({
        heard: "Nimm die Reisbandnudeln raus und ohne Sojasoße",
        foods: { include: ["Cabbage"], exclude: ["Sojasoße"] },
      }),
      active,
    );

    expect(calls[0]!.prompt).toContain('"includeIngredients":["Cabbage","Rice noodles","Soy sauce"]');
    expect(params(result.filters).getAll("inc")).toEqual([ids["cabbage"]]);
    expect(params(result.filters).getAll("exc")).toEqual([ids["soy-sauce"]]);
  });

  it("maps an English sentence, with a free-text exclude for an unknown food", async () => {
    const { result } = await askFoods(
      answer({
        heard: "I have chickpeas and soy sauce, but no cilantro",
        foods: { include: ["chickpeas", "soy sauce"], exclude: ["cilantro"] },
      }),
    );

    expect(params(result.filters).getAll("inc")).toEqual([ids["chickpeas"], ids["soy-sauce"]]);
    // "cilantro" is not in this test catalog: a free-text exclude term.
    expect(params(result.filters).getAll("exc")).toEqual(["cilantro"]);
    expect(params(result.filters).get("q")).toBeNull();
  });
});

describe("Voice filter: how several foods combine", () => {
  let ids: Record<string, string>;
  let three: string;

  beforeAll(async () => {
    const catalog = await loadIngredientCatalog(payload);
    ids = Object.fromEntries(
      [...catalog.byId.values()].map((ingredient) => [ingredient.key, String(ingredient.id)]),
    );
    three = `inc=${ids["cabbage"]}&inc=${ids["rice-noodles"]}&inc=${ids["soy-sauce"]}`;
  });

  const owner = { include: ["Spitzkohl", "Reisbandnudeln", "Sojasoße"], exclude: [] };

  it("offers the model the include mode, with the current value", async () => {
    const { calls } = await ask(
      answer({ heard: "Ich habe Spitzkohl, Reisbandnudeln und Sojasoße", foods: owner }),
      `${three}&incmode=all`,
    );

    expect(calls[0]!.prompt).toContain('"includeMode":"ALL"');
    expect(calls[0]!.prompt).toContain("includeMode: ANY = ");
    expect(calls[0]!.prompt).toContain("; ALL = ");
    expect(Object.keys(calls[0]!.schema.shape.filters.shape)).toContain("includeMode");
  });

  it("'ich habe X, Y und Z' sets the default: most used first", async () => {
    const { result } = await ask(
      answer({
        heard: "Ich habe Spitzkohl, Reisbandnudeln und Sojasoße",
        filters: { includeMode: "ANY" },
        foods: owner,
      }),
      `${three}&incmode=all`,
    );

    expect(result.filters).toBe(three);
  });

  it("'Rezepte mit X und Y' keeps the default", async () => {
    const { result } = await ask(
      answer({
        heard: "Rezepte mit Spitzkohl und Sojasoße",
        filters: { includeMode: null },
        foods: { include: ["Spitzkohl", "Sojasoße"], exclude: [] },
      }),
    );

    expect(result.filters).toBe(`inc=${ids["cabbage"]}&inc=${ids["soy-sauce"]}`);
  });

  it("'nur Rezepte, die alles enthalten' sets must contain all and keeps the foods", async () => {
    const { result } = await ask(
      answer({
        heard: "Nur Rezepte, die alles enthalten",
        filters: { includeMode: "ALL" },
        foods: owner,
      }),
      three,
    );

    expect(result.filters).toBe(`${three}&incmode=all`);
  });

  it("'I have X and Y, must contain all' in English", async () => {
    const { result } = await ask(
      answer({
        heard: "I have cabbage and soy sauce, must contain all",
        filters: { includeMode: "all" },
        foods: { include: ["cabbage", "soy sauce"], exclude: [] },
      }),
    );

    expect(result.filters).toBe(`inc=${ids["cabbage"]}&inc=${ids["soy-sauce"]}&incmode=all`);
  });
});

describe("Voice filter: request guards", () => {
  it("requires an active Household member", async () => {
    const fake = fakeModel(answer({}));

    await expect(
      voiceFilterRequest(await createLocalReq({}, payload), { audio: AUDIO, mimeType: MIME, filters: "" }, fake.deps),
    ).rejects.toThrow("An active Household membership is required.");
    expect(fake.calls).toHaveLength(0);
  });

  it("is off without the Gemini key", async () => {
    const fake = fakeModel(answer({}), { configured: false });

    await expect(
      voiceFilterRequest(await asAlex(), { audio: AUDIO, mimeType: MIME, filters: "" }, fake.deps),
    ).rejects.toThrow(VOICE_FILTER_MESSAGES.off);
    expect(fake.calls).toHaveLength(0);
  });

  it("rejects a recording over the size cap and accepts one at the cap", async () => {
    const tooLarge = Buffer.alloc(VOICE_MAX_AUDIO_BYTES + 1, 1).toString("base64");
    const atCap = Buffer.alloc(VOICE_MAX_AUDIO_BYTES, 1).toString("base64");
    const fake = fakeModel(answer({ filters: { cuisines: ["indian"] } }));

    await expect(
      voiceFilterRequest(await asAlex(), { audio: tooLarge, mimeType: MIME, filters: "" }, fake.deps),
    ).rejects.toThrow(VOICE_FILTER_MESSAGES.tooLarge);
    expect(fake.calls).toHaveLength(0);

    await expect(
      voiceFilterRequest(await asAlex(), { audio: atCap, mimeType: MIME, filters: "" }, fake.deps),
    ).resolves.toMatchObject({ status: "applied" });
    expect(fake.calls).toHaveLength(1);
  });

  it("rejects an empty recording and a type that is not audio", async () => {
    const fake = fakeModel(answer({}));

    await expect(
      voiceFilterRequest(await asAlex(), { audio: "", mimeType: MIME, filters: "" }, fake.deps),
    ).rejects.toThrow(VOICE_FILTER_MESSAGES.empty);
    await expect(
      voiceFilterRequest(await asAlex(), { audio: AUDIO, mimeType: "video/mp4", filters: "" }, fake.deps),
    ).rejects.toThrow(VOICE_FILTER_MESSAGES.unsupportedType);
    expect(fake.calls).toHaveLength(0);
  });

  it(`limits each member to ${VOICE_RATE_LIMIT} requests a minute`, async () => {
    const fake = fakeModel(answer({ filters: { cuisines: ["indian"] } }));
    const args = { audio: AUDIO, mimeType: MIME, filters: "" };

    for (let index = 0; index < VOICE_RATE_LIMIT; index += 1) {
      await voiceFilterRequest(await asAlex(), args, fake.deps);
    }
    await expect(voiceFilterRequest(await asAlex(), args, fake.deps)).rejects.toThrow(
      VOICE_FILTER_MESSAGES.rateLimited,
    );
    expect(fake.calls).toHaveLength(VOICE_RATE_LIMIT);

    // Another member has their own window.
    await expect(
      voiceFilterRequest(await createLocalReq({ user: sam }, payload), args, fake.deps),
    ).resolves.toMatchObject({ status: "applied" });
  });

  it("answers with a member-readable error when the model fails", async () => {
    const fake = fakeModel(() => {
      throw new Error("503 high demand");
    });

    await expect(
      voiceFilterRequest(await asAlex(), { audio: AUDIO, mimeType: MIME, filters: "" }, fake.deps),
    ).rejects.toThrow(VOICE_FILTER_MESSAGES.failed);
    expect(fake.logs[0]).toContain("result=failed error=Error");
  });
});
