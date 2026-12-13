import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  captureRecipeSource,
  completeDraftExtraction,
  configureCaptureExtraction,
  confirmCapture,
  submitCapture,
} from "../../src/capture/capture-drafts";
import {
  readCaptureVideo,
  readRecipeVideo,
  VIDEO_NOTHING_FOUND_WARNING,
} from "../../src/capture/capture-video-read";
import type { RecipeExtraction } from "../../src/extraction";
import { CAPTION_HOLDS_NO_RECIPE_WARNING } from "../../src/extraction/adapters/instagram";
import {
  VIDEO_READ_METHOD,
  VIDEO_READ_WARNING,
  videoReadDecision,
  type VideoReaderDeps,
  type VideoRecipeOutput,
} from "../../src/extraction/video-reader";
import { VIDEO_READ_SKIP_MESSAGES } from "../../src/extraction/video-read-rule";
import { normalizeRecipeContent, type PartialRecipeContent } from "../../src/recipes/recipe-content";
import { recipeContentGapWarnings } from "../../src/recipes/recipe-savability";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";

await createPostgresTestDatabase("foodorio_video_read_test");
process.env.PAYLOAD_SECRET = "video-read-integration-test-secret";

let payload: Payload;
let alex: TypedUser;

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
  const login = await payload.login({
    collection: "product-accesses",
    data: { username: "trial-member-alex-access", password: "trial-access-alex" },
  });
  alex = login.user!;
  configureCaptureExtraction(async () => {});
});

afterAll(async () => {
  await payload?.destroy();
});

const memberReq = () => createLocalReq({ user: alex }, payload);
const trustedReq = () => createLocalReq({}, payload);

let keys = 0;

/** A processing draft for an Instagram reel with a Stored video. */
async function draftWithVideo(
  shortcode: string,
  video: { durationSeconds: number | null; bytes?: number } = { durationSeconds: 45 },
) {
  const { draftId } = await submitCapture(await memberReq(), `https://www.instagram.com/reel/${shortcode}/`);
  keys += 1;
  const key = `videos/${String(keys).padStart(32, "0")}.mp4`;
  await payload.update({
    collection: "capture-drafts",
    id: draftId!,
    data: {
      videoUrl: `https://storage.googleapis.com/foodorio-test/${key}`,
      videoStorageKey: key,
      videoBytes: video.bytes ?? 12_000_000,
      videoDurationSeconds: video.durationSeconds,
      videoFetchedAt: "2026-12-13T09:00:00.000Z",
    },
    overrideAccess: true,
  });
  return draftId!;
}

/** The caption result as the Capture workflow hands it to the step. */
function captionExtraction(content: PartialRecipeContent, warnings?: string[]): RecipeExtraction {
  const normalized = normalizeRecipeContent(content);
  return {
    adapter: "instagram",
    content: normalized,
    estimated: [],
    method: "page-metadata",
    warnings: warnings ?? [CAPTION_HOLDS_NO_RECIPE_WARNING, ...recipeContentGapWarnings(normalized)],
  };
}

const videoRecipe: VideoRecipeOutput = {
  isRecipe: true,
  title: "Ofenkartoffeln",
  description: null,
  servings: 2,
  prepTimeMinutes: null,
  cookTimeMinutes: null,
  totalTimeMinutes: null,
  ingredients: [
    {
      heading: null,
      original: "500 g Kartoffeln",
      quantity: 500,
      quantityMax: null,
      unit: "g",
      name: "Kartoffeln",
      qualifiers: null,
      evidence: "spoken",
    },
    {
      heading: null,
      original: "2 EL Olivenöl",
      quantity: 2,
      quantityMax: null,
      unit: "EL",
      name: "Olivenöl",
      qualifiers: null,
      evidence: "seen",
    },
  ],
  steps: [
    { heading: null, text: "Kartoffeln halbieren." },
    { heading: null, text: "40 Minuten bei 200 °C backen." },
  ],
  dietConflicts: { vegetarian: [], vegan: [], glutenFree: [], dairyFree: [], lowCarb: ["500 g Kartoffeln"] },
  course: "side",
  cuisine: null,
  occasion: "weekday",
  tags: ["potatoes"],
  estimates: {
    servings: null,
    prepTimeMinutes: 10,
    cookTimeMinutes: 40,
    totalTimeMinutes: 50,
    difficulty: "easy",
  },
  difficulty: null,
  warnings: [],
};

/** The video model faked at the reader's seam. */
function reader(
  answer: VideoRecipeOutput | Error,
  overrides: Partial<VideoReaderDeps> = {},
) {
  const log = vi.fn();
  const callModel = vi.fn<VideoReaderDeps["callModel"]>(async () => {
    if (answer instanceof Error) throw answer;
    return { output: answer, usage: { inputTokens: 14_000, outputTokens: 900 } };
  });
  const deps: VideoReaderDeps = {
    configured: true,
    modelId: "gemini-test-flash",
    loadVideo: vi.fn(async () => new Uint8Array(16)),
    callModel,
    log,
    now: () => 1_000,
    ...overrides,
  };
  return { deps, callModel, log };
}

const draftOf = (id: number) => payload.findByID({ collection: "capture-drafts", id });

describe("Read a Recipe from the Stored video: the Capture step", () => {
  it("found: fills the empty draft from the video and marks it as read from the video", async () => {
    const draftId = await draftWithVideo("FOUND1");
    const { deps, callModel, log } = reader(videoRecipe);

    const result = await readCaptureVideo(
      await trustedReq(),
      draftId,
      1,
      captionExtraction({ title: "Instagram reel", description: "Ofenkartoffeln 🥔 Rezept im Video" }),
      deps,
    );

    expect(result.outcome).toBe("read");
    const { extraction } = result;
    expect(extraction.method).toBe(VIDEO_READ_METHOD);
    expect(extraction.content.title).toBe("Ofenkartoffeln");
    expect(extraction.content.servings).toBe(2);
    expect(extraction.content.steps).toHaveLength(2);
    // Said: the amount stays. Only seen: no amount, whatever the model said.
    expect(extraction.content.ingredients[0]).toMatchObject({ original: "500 g Kartoffeln", quantity: 500, unit: "g" });
    expect(extraction.content.ingredients[1]).toMatchObject({ original: "Olivenöl", quantity: null, unit: null });
    // Times are estimates; stated servings are not.
    expect(extraction.estimated).toEqual(
      expect.arrayContaining(["prepTimeMinutes", "cookTimeMinutes", "totalTimeMinutes", "difficulty"]),
    );
    expect(extraction.estimated).not.toContain("servings");
    expect(extraction.warnings[0]).toBe(VIDEO_READ_WARNING);
    expect(extraction.warnings).toContain("One ingredient was only seen in the video, so it has no amount.");
    expect(extraction.warnings).not.toContain(CAPTION_HOLDS_NO_RECIPE_WARNING);
    expect(extraction.warnings.join(" ")).not.toMatch(/No ingredients|No preparation steps/);

    // The caption reaches the model as context.
    expect(callModel.mock.calls[0][0].prompt).toContain("Rezept im Video");
    // A difficulty the video does not state is an estimate: the first real
    // reads returned "medium" as a stated value for three reels without it.
    expect(callModel.mock.calls[0][0].system).toContain(
      "Times, servings and difficulty in their own fields only when said, shown as text, or in the caption",
    );
    expect((await draftOf(draftId)).videoReadAt).toBeTruthy();

    // One log line, without content.
    expect(log).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls[0][0]);
    expect(line).toMatch(/^\[video-read\] model=gemini-test-flash seconds=45 bytes=12000000 ms=0 result=found inputTokens=14000 outputTokens=900$/);
  });

  it("nothing found: keeps the caption result, says so, and counts as read", async () => {
    const draftId = await draftWithVideo("NOTHING1");
    const { deps } = reader({ ...videoRecipe, isRecipe: false, ingredients: [], steps: [] });
    const base = captionExtraction({ title: "Instagram reel" });

    const result = await readCaptureVideo(await trustedReq(), draftId, 1, base, deps);

    expect(result.outcome).toBe("nothingFound");
    expect(result.extraction.content).toEqual(base.content);
    expect(result.extraction.method).toBe("page-metadata");
    expect(result.extraction.warnings).toContain(VIDEO_NOTHING_FOUND_WARNING);
    expect((await draftOf(draftId)).videoReadAt).toBeTruthy();
  });

  it("failure: the draft continues as before, and the read mark is cleared", async () => {
    const draftId = await draftWithVideo("FAIL1");
    const { deps, log } = reader(new Error("upstream 500"));
    const base = captionExtraction({ title: "Instagram reel" });

    const result = await readCaptureVideo(await trustedReq(), draftId, 1, base, deps);

    expect(result).toEqual({ outcome: "failed", extraction: base });
    expect((await draftOf(draftId)).videoReadAt).toBeNull();
    expect(String(log.mock.calls[0][0])).toContain("result=failed error=Error");
    expect(String(log.mock.calls[0][0])).not.toContain("upstream");
  });

  it("feature off: no model call, nothing changes", async () => {
    const draftId = await draftWithVideo("OFF1");
    const { deps, callModel } = reader(videoRecipe, { configured: false });
    const base = captionExtraction({ title: "Instagram reel" });

    await expect(readCaptureVideo(await trustedReq(), draftId, 1, base, deps)).resolves.toEqual({
      outcome: "skipped",
      extraction: base,
    });
    expect(callModel).not.toHaveBeenCalled();
    expect((await draftOf(draftId)).videoReadAt ?? null).toBeNull();
  });

  it("over 3 minutes: skipped; an unknown duration falls back to the file size", async () => {
    const long = await draftWithVideo("LONG1", { durationSeconds: 181 });
    const big = await draftWithVideo("BIG1", { durationSeconds: null, bytes: 60_000_000 });
    const small = await draftWithVideo("SMALL1", { durationSeconds: null, bytes: 20_000_000 });
    const { deps, callModel } = reader(videoRecipe);
    const base = captionExtraction({ title: "Instagram reel" });

    expect((await readCaptureVideo(await trustedReq(), long, 1, base, deps)).outcome).toBe("skipped");
    expect((await readCaptureVideo(await trustedReq(), big, 1, base, deps)).outcome).toBe("skipped");
    expect(callModel).not.toHaveBeenCalled();
    expect((await readCaptureVideo(await trustedReq(), small, 1, base, deps)).outcome).toBe("read");
  });

  it("a draft with ingredients and steps is not read", async () => {
    const draftId = await draftWithVideo("FULL1");
    const { deps, callModel } = reader(videoRecipe);
    const base = captionExtraction({
      title: "Kartoffelsalat",
      ingredients: [{ original: "1 kg Kartoffeln" }],
      steps: [{ text: "Kochen." }],
    });

    expect((await readCaptureVideo(await trustedReq(), draftId, 1, base, deps)).outcome).toBe("skipped");
    expect(callModel).not.toHaveBeenCalled();
  });

  it("merge rule: keeps the caption's ingredients, title and servings; fills only the steps", async () => {
    const draftId = await draftWithVideo("MERGE1");
    const { deps } = reader(videoRecipe);
    const base = captionExtraction({
      title: "Kartoffelsalat",
      servings: 4,
      ingredients: [{ original: "1 kg Kartoffeln" }, { original: "1 Zwiebel" }],
    });

    const { extraction } = await readCaptureVideo(await trustedReq(), draftId, 1, base, deps);

    expect(extraction.content.title).toBe("Kartoffelsalat");
    expect(extraction.content.servings).toBe(4);
    expect(extraction.content.ingredients.map((item) => item.original)).toEqual(["1 kg Kartoffeln", "1 Zwiebel"]);
    expect(extraction.content.steps.map((step) => step.text)).toEqual([
      "Kartoffeln halbieren.",
      "40 Minuten bei 200 °C backen.",
    ]);
    expect(extraction.method).toBe(VIDEO_READ_METHOD);
    expect(extraction.warnings.join(" ")).not.toMatch(/No preparation steps/);
  });

  it("once per Source: a read draft hands the mark to its Source, and the next Capture skips", async () => {
    const draftId = await draftWithVideo("ONCE1");
    const first = reader(videoRecipe);
    const { extraction } = await readCaptureVideo(
      await trustedReq(),
      draftId,
      1,
      captionExtraction({ title: "Instagram reel" }),
      first.deps,
    );
    // A retried step of the same draft does not read again.
    const retried = reader(videoRecipe);
    expect(
      (await readCaptureVideo(await trustedReq(), draftId, 1, captionExtraction({ title: "Instagram reel" }), retried.deps))
        .outcome,
    ).toBe("skipped");
    expect(retried.callModel).not.toHaveBeenCalled();

    await completeDraftExtraction(await trustedReq(), draftId, 1, {
      ok: true,
      content: extraction.content,
      imageId: null,
      method: extraction.method,
      warnings: extraction.warnings,
      estimated: extraction.estimated,
    });
    const saved = await confirmCapture(await memberReq(), draftId, extraction.content, { addToTryQueue: false });
    const sourceId = typeof saved.source === "object" ? saved.source.id : saved.source;
    expect((await payload.findByID({ collection: "sources", id: sourceId })).videoReadAt).toBeTruthy();
    const snapshot = await payload.find({ collection: "source-snapshots", where: { source: { equals: sourceId } } });
    expect(snapshot.docs[0]?.extractionMethod).toBe(VIDEO_READ_METHOD);

    // Capture again: a new draft of the same Source, its video copied over.
    const { draftId: again } = await captureRecipeSource(await memberReq(), saved.id);
    const source = await payload.findByID({ collection: "sources", id: sourceId });
    await payload.update({
      collection: "capture-drafts",
      id: again!,
      data: { videoUrl: source.videoUrl, videoStorageKey: source.videoStorageKey, videoDurationSeconds: 45 },
      overrideAccess: true,
    });
    const second = reader(videoRecipe);
    expect(
      (await readCaptureVideo(await trustedReq(), again!, 1, captionExtraction({ title: "Instagram reel" }), second.deps))
        .outcome,
    ).toBe("skipped");
    expect(second.callModel).not.toHaveBeenCalled();
  });
});

describe("Read from video on an existing Recipe", () => {
  /** A link-only Recipe whose Instagram Source has a Stored video. */
  async function linkOnlyRecipeWithVideo(shortcode: string) {
    const draftId = await draftWithVideo(shortcode);
    await completeDraftExtraction(await trustedReq(), draftId, 1, {
      ok: true,
      content: { title: "Reel" },
      imageId: null,
      method: "page-metadata",
      warnings: [],
    });
    return confirmCapture(await memberReq(), draftId, { title: "Reel" }, { addToTryQueue: false });
  }

  it("starts a review draft of the post for the Recipe; the Recipe is not changed", async () => {
    const saved = await linkOnlyRecipeWithVideo("ACTION1");

    const { draftId } = await readRecipeVideo(await memberReq(), saved.id, { configured: true });

    const draft = await draftOf(draftId!);
    expect(draft).toMatchObject({
      status: "processing",
      normalizedUrl: "https://www.instagram.com/reel/ACTION1",
    });
    expect(typeof draft.recipe === "object" ? draft.recipe?.id : draft.recipe).toBe(saved.id);
    expect((await payload.findByID({ collection: "recipes", id: saved.id })).linkOnly).toBe(true);
  });

  it("refuses when the feature is off or the video was read before", async () => {
    const saved = await linkOnlyRecipeWithVideo("ACTION2");

    await expect(readRecipeVideo(await memberReq(), saved.id, { configured: false })).rejects.toThrow(
      VIDEO_READ_SKIP_MESSAGES.off,
    );

    const sourceId = typeof saved.source === "object" ? saved.source.id : saved.source;
    await payload.update({
      collection: "sources",
      id: sourceId,
      data: { videoReadAt: "2026-12-13T10:00:00.000Z" },
      overrideAccess: true,
    });
    await expect(readRecipeVideo(await memberReq(), saved.id, { configured: true })).rejects.toThrow(
      VIDEO_READ_SKIP_MESSAGES.readBefore,
    );
  });
});

describe("videoReadDecision", () => {
  const video = { videoUrl: "https://storage.test/v.mp4", videoDurationSeconds: 30, videoBytes: 5_000_000 };
  const empty = { ingredients: [], steps: [] };

  it("reads a short video of a draft with no ingredients or no steps, once", () => {
    expect(videoReadDecision({ configured: true, video, content: empty, readAt: null })).toEqual({ read: true });
    expect(
      videoReadDecision({ configured: true, video, content: { ingredients: [1], steps: [] }, readAt: null }),
    ).toEqual({ read: true });
    expect(videoReadDecision({ configured: true, video, content: empty, readAt: "2026-12-13" })).toEqual({
      read: false,
      reason: "readBefore",
    });
    expect(videoReadDecision({ configured: true, video: null, content: empty, readAt: null })).toEqual({
      read: false,
      reason: "noVideo",
    });
    expect(
      videoReadDecision({ configured: true, video: { ...video, videoDurationSeconds: 180 }, content: empty, readAt: null }),
    ).toEqual({ read: true });
  });
});
