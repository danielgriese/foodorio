import type { Payload, PayloadRequest, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";
import { seedVoiceFilterLibrary } from "../helpers/voice-filter-library";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { createRecipeFolder } from "../../src/recipes/recipe-folders";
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
