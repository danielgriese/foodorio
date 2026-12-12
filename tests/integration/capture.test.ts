import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  captureRecipeSource,
  completeDraftExtraction,
  configureCaptureExtraction,
  confirmCapture,
  retryCapture,
  submitCapture,
  updateRecipeContent,
} from "../../src/capture/capture-drafts";
import { createManualRecipe } from "../../src/capture/capture-inputs";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { saveSourceUrl } from "../../src/recipes/recipe-library";

await createPostgresTestDatabase("foodorio_capture_test");
process.env.PAYLOAD_SECRET = "capture-integration-test-secret";

let payload: Payload;
let alex: TypedUser;
const started: Array<[number, number]> = [];

const pancakes = {
  title: "Easy pancakes",
  ingredients: [{ original: "100g plain flour" }, { original: "2 large eggs" }],
  steps: [{ text: "Whisk everything." }, { text: "Fry thin pancakes." }],
};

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

  if (!login.user) {
    throw new Error("Expected Alex's trial access to authenticate.");
  }

  alex = login.user;
  configureCaptureExtraction(async (draftId, attempt) => {
    started.push([draftId, attempt]);
  });
});

afterAll(async () => {
  await payload?.destroy();
});

const memberReq = () => createLocalReq({ user: alex }, payload);
const trustedReq = () => createLocalReq({}, payload);

async function extractInto(draftId: number, attempt = 1) {
  await completeDraftExtraction(await trustedReq(), draftId, attempt, {
    ok: true,
    content: pancakes,
    imageId: null,
    method: "json-ld",
    warnings: [],
  });
}

describe("Capture", () => {
  it("creates one processing draft per Source and starts extraction", async () => {
    const req = await memberReq();
    const first = await submitCapture(req, "https://example.com/pancakes?utm_source=x");
    const again = await submitCapture(req, "https://example.com/pancakes");

    expect(first.draftId).toEqual(expect.any(Number));
    expect(again).toEqual(first);
    expect(started).toContainEqual([first.draftId, 1]);
  });

  it("confirms a ready draft into a queued Recipe with one Source snapshot", async () => {
    const req = await memberReq();
    const { draftId } = await submitCapture(req, "https://example.com/pancakes");
    await extractInto(draftId!);

    const recipe = await confirmCapture(await memberReq(), draftId!, pancakes, {
      addToTryQueue: true,
    });

    expect(recipe).toMatchObject({ title: "Easy pancakes", linkOnly: false, inTryQueue: true });
    expect(recipe.ingredients?.[0]).toMatchObject({ quantity: 100, unit: "g", name: "plain flour" });
    expect(
      (await payload.count({ collection: "source-snapshots" })).totalDocs,
    ).toBe(1);
    expect(
      (await payload.count({ collection: "capture-drafts", where: { id: { equals: draftId } } }))
        .totalDocs,
    ).toBe(0);
    await expect(submitCapture(await memberReq(), "https://example.com/pancakes")).resolves.toEqual({
      draftId: null,
      recipeId: recipe.id,
    });
  });

  it("saves a draft without ingredients or steps as a link-only Recipe with no snapshot", async () => {
    const { draftId } = await submitCapture(await memberReq(), "https://example.com/link-in-bio");
    await extractInto(draftId!);

    const recipe = await confirmCapture(
      await memberReq(),
      draftId!,
      { title: "Crispy gnocchi", ingredients: [], steps: [] },
      { addToTryQueue: true },
    );

    expect(recipe).toMatchObject({ title: "Crispy gnocchi", linkOnly: true, inTryQueue: true });
    const sourceId = typeof recipe.source === "object" ? recipe.source.id : recipe.source;
    expect(
      (
        await payload.count({
          collection: "source-snapshots",
          where: { source: { equals: sourceId } },
        })
      ).totalDocs,
    ).toBe(0);

    // Capture again later: the link-only Recipe is enriched and gets its snapshot.
    const again = await captureRecipeSource(await memberReq(), recipe.id);
    await extractInto(again.draftId!);
    const enriched = await confirmCapture(
      await memberReq(),
      again.draftId!,
      { ...pancakes, title: "Crispy gnocchi" },
      { addToTryQueue: false },
    );

    expect(enriched).toMatchObject({ id: recipe.id, linkOnly: false, inTryQueue: true });
    expect(
      (
        await payload.count({
          collection: "source-snapshots",
          where: { source: { equals: sourceId } },
        })
      ).totalDocs,
    ).toBe(1);
  });

  it("refuses a Recipe without a title, and one with neither content nor a Source link", async () => {
    const { draftId } = await submitCapture(await memberReq(), "https://example.com/untitled");
    await extractInto(draftId!);

    await expect(
      confirmCapture(await memberReq(), draftId!, { title: " ", ingredients: [], steps: [] }, {
        addToTryQueue: true,
      }),
    ).rejects.toThrow("Add a title.");
    await expect(
      createManualRecipe(await memberReq(), { title: "Nothing", ingredients: [], steps: [] }, {
        addToTryQueue: true,
      }),
    ).rejects.toThrow("Add ingredients or preparation steps.");
  });

  it("keeps partial content: ingredients without steps make a full Recipe", async () => {
    const { draftId } = await submitCapture(await memberReq(), "https://example.com/ingredients-only");
    await extractInto(draftId!);

    const recipe = await confirmCapture(
      await memberReq(),
      draftId!,
      { title: "Pesto", ingredients: [{ original: "1 bunch basil" }], steps: [] },
      { addToTryQueue: false },
    );

    expect(recipe).toMatchObject({ linkOnly: false });
    expect(recipe.ingredients).toHaveLength(1);
  });

  it("applies the same rule when a Recipe is edited", async () => {
    const { draftId } = await submitCapture(await memberReq(), "https://example.com/edit-to-link");
    await extractInto(draftId!);
    const linked = await confirmCapture(await memberReq(), draftId!, pancakes, {
      addToTryQueue: false,
    });

    const emptied = await updateRecipeContent(await memberReq(), linked.id, {
      title: "Easy pancakes",
      ingredients: [],
      steps: [],
    });
    expect(emptied).toMatchObject({ linkOnly: true });

    const refilled = await updateRecipeContent(await memberReq(), linked.id, {
      title: "Easy pancakes",
      steps: [{ text: "Fry." }],
    });
    expect(refilled).toMatchObject({ linkOnly: false });

    const written = await createManualRecipe(await memberReq(), pancakes, { addToTryQueue: false });
    await expect(
      updateRecipeContent(await memberReq(), written.id, {
        title: "Easy pancakes",
        ingredients: [],
        steps: [],
      }),
    ).rejects.toThrow("Add ingredients or preparation steps.");
  });

  it("keeps the Source image and creator when pasted text is read for a link draft", async () => {
    const { draftId } = await submitCapture(await memberReq(), "https://example.com/reel");
    await completeDraftExtraction(await trustedReq(), draftId!, 1, {
      ok: true,
      content: { title: "Reel", imageUrl: "https://example.com/thumb.jpg", creatorName: "@cook" },
      imageId: null,
      method: "page-metadata",
      warnings: [],
    });
    await retryCapture(await memberReq(), draftId!);
    await completeDraftExtraction(await trustedReq(), draftId!, 2, {
      ok: true,
      content: { title: "Bowl", ingredients: [{ original: "200 g quinoa" }] },
      imageId: null,
      method: "model-assisted",
      warnings: [],
    });

    const draft = await payload.findByID({ collection: "capture-drafts", id: draftId! });
    expect(draft).toMatchObject({
      status: "ready",
      title: "Bowl",
      imageUrl: "https://example.com/thumb.jpg",
      creatorName: "@cook",
    });
  });

  it("stores course and cuisine as presets", async () => {
    const { draftId } = await submitCapture(await memberReq(), "https://example.com/presets");
    await completeDraftExtraction(await trustedReq(), draftId!, 1, {
      ok: true,
      content: { ...pancakes, course: "Hauptgericht", cuisine: "Klingon" },
      imageId: null,
      method: "json-ld",
      warnings: [],
    });

    const draft = await payload.findByID({ collection: "capture-drafts", id: draftId! });
    expect(draft).toMatchObject({ course: "main", cuisine: null });
  });

  it("ignores results from a stale extraction attempt after a retry", async () => {
    const { draftId } = await submitCapture(await memberReq(), "https://example.com/retry");
    await completeDraftExtraction(await trustedReq(), draftId!, 1, {
      ok: false,
      errorMessage: "The Source returned HTTP 503.",
    });
    await retryCapture(await memberReq(), draftId!);
    await extractInto(draftId!, 1);

    const draft = await payload.findByID({ collection: "capture-drafts", id: draftId! });
    expect(draft).toMatchObject({ status: "processing", attempt: 2 });
  });

  it("enriches a link-only stub in place and keeps its queue state and judgment", async () => {
    const stub = await saveSourceUrl(await memberReq(), "https://example.com/lasagne");
    await payload.update({
      collection: "recipes",
      id: stub.id,
      data: { judgment: "favorite", inTryQueue: true },
      context: { allowRecipeLifecycleMutation: true },
    });

    const { draftId } = await captureRecipeSource(await memberReq(), stub.id);
    await extractInto(draftId!);
    const recipe = await confirmCapture(await memberReq(), draftId!, { ...pancakes, title: "Lasagne" }, {
      addToTryQueue: false,
    });

    expect(recipe).toMatchObject({
      id: stub.id,
      title: "Lasagne",
      linkOnly: false,
      judgment: "favorite",
      inTryQueue: true,
    });
  });
});
