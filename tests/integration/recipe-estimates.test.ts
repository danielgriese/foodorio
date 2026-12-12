import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import type { Recipe } from "../../src/payload-types";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  completeDraftExtraction,
  configureCaptureExtraction,
  confirmCapture,
  submitCapture,
  updateRecipeContent,
} from "../../src/capture/capture-drafts";
import { recipeContentFromDoc } from "../../src/collections/fields/recipe-content-fields";
import type { ExtractionAdapter, ExtractionResult } from "../../src/extraction";
import { extractRecipe } from "../../src/extraction";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { estimateStoredRecipes } from "../../src/recipes/estimate-recipes";
import { keptEstimates } from "../../src/recipes/recipe-estimates";
import { normalizeRecipeContent } from "../../src/recipes/recipe-content";

await createPostgresTestDatabase("foodorio_estimates_test");
process.env.PAYLOAD_SECRET = "estimates-integration-test-secret";

let payload: Payload;
let alex: TypedUser;

function adapter(result: ExtractionResult): ExtractionAdapter {
  return { name: "fake", matches: () => true, extract: async () => result };
}

const input = { kind: "url" as const, url: "https://example.com/r", normalizedUrl: "https://example.com/r" };
const pasta = {
  title: "Quick tomato pasta",
  ingredients: [{ original: "400 g spaghetti" }, { original: "1 can tomatoes" }],
  steps: [{ text: "Cook the pasta." }, { text: "Simmer the sauce and toss." }],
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
  configureCaptureExtraction(async () => {});
});

afterAll(async () => {
  await payload?.destroy();
});

const memberReq = () => createLocalReq({ user: alex }, payload);
const trustedReq = () => createLocalReq({}, payload);

describe("Estimates at extraction", () => {
  it("lets a value the Source states win and lists only the estimates", async () => {
    const extraction = await extractRecipe(input, [
      adapter({
        content: { ...pasta, servings: 4, totalTimeMinutes: 25 },
        warnings: [],
        method: "model-assisted",
        classified: true,
        estimates: {
          servings: 6,
          totalTimeMinutes: 40,
          prepTimeMinutes: 10,
          cookTimeMinutes: 15,
          difficulty: "easy",
          occasion: "weekday",
          course: "main",
        },
      }),
    ]);

    expect(extraction.content).toMatchObject({
      servings: 4,
      totalTimeMinutes: 25,
      prepTimeMinutes: 10,
      cookTimeMinutes: 15,
      difficulty: "easy",
      occasion: "weekday",
      course: "main",
    });
    expect(extraction.estimated).toEqual([
      "prepTimeMinutes",
      "cookTimeMinutes",
      "difficulty",
      "occasion",
      "course",
    ]);
  });

  it("estimates nothing for a link-only Capture with only a title", async () => {
    const classify = vi.fn();
    const extraction = await extractRecipe(
      input,
      [
        adapter({
          content: { title: "Reel" },
          warnings: [],
          method: "page-metadata",
          estimates: { servings: 2, totalTimeMinutes: 30, occasion: "weekday" },
        }),
      ],
      classify,
    );

    expect(classify).not.toHaveBeenCalled();
    expect(extraction.estimated).toEqual([]);
    expect(extraction.content).toMatchObject({
      servings: null,
      totalTimeMinutes: null,
      occasion: null,
    });
  });

  it("fills missing values from the classification call for structured data", async () => {
    const classify = vi.fn(async () => ({
      tags: ["pasta"],
      estimates: { servings: 4, prepTimeMinutes: 10, totalTimeMinutes: 99, occasion: "weekday" as const },
    }));
    const extraction = await extractRecipe(
      input,
      [adapter({ content: { ...pasta, totalTimeMinutes: 20 }, warnings: [], method: "json-ld" })],
      classify,
    );

    expect(classify).toHaveBeenCalledTimes(1);
    expect(extraction.content).toMatchObject({ servings: 4, prepTimeMinutes: 10, totalTimeMinutes: 20 });
    expect(extraction.estimated).toEqual(["servings", "prepTimeMinutes", "occasion"]);
  });
});

describe("Estimates on Capture drafts and Recipes", () => {
  async function readyDraft(url: string) {
    const { draftId } = await submitCapture(await memberReq(), url);
    await completeDraftExtraction(await trustedReq(), draftId!, 1, {
      ok: true,
      content: { ...pasta, servings: 4, prepTimeMinutes: 10, totalTimeMinutes: 25, occasion: "weekday" },
      imageId: null,
      method: "model-assisted",
      warnings: [],
      estimated: ["servings", "prepTimeMinutes", "occasion"],
    });
    return payload.findByID({ collection: "capture-drafts", id: draftId!, depth: 0, showHiddenFields: true });
  }

  it("records the estimates on the draft and the Recipe; the snapshot keeps Source values", async () => {
    const draft = await readyDraft("https://example.com/estimated-pasta");

    expect(draft.estimatedFields).toEqual(["servings", "prepTimeMinutes", "occasion"]);
    expect(draft.extracted).toMatchObject({ servings: null, totalTimeMinutes: 25, occasion: null });

    const recipe = await confirmCapture(await memberReq(), draft.id, recipeContentFromDoc(draft), {
      addToTryQueue: true,
    });
    const snapshot = await payload.find({ collection: "source-snapshots", limit: 1, sort: "-createdAt" });

    expect(recipe).toMatchObject({ servings: 4, prepTimeMinutes: 10, occasion: "weekday" });
    expect(recipe.estimatedFields).toEqual(["servings", "prepTimeMinutes", "occasion"]);
    expect(recipe.estimatesCheckedAt).toEqual(expect.any(String));
    expect(snapshot.docs[0].content).toMatchObject({ servings: null, totalTimeMinutes: 25 });
  });

  it("drops a field a member changes at review, and later on edit", async () => {
    const draft = await readyDraft("https://example.com/reviewed-pasta");
    const reviewed = { ...recipeContentFromDoc(draft), servings: 2 };
    const recipe = await confirmCapture(await memberReq(), draft.id, reviewed, {
      addToTryQueue: true,
    });

    expect(recipe.estimatedFields).toEqual(["prepTimeMinutes", "occasion"]);

    const edited = await updateRecipeContent(await memberReq(), recipe.id, {
      ...recipeContentFromDoc(recipe),
      occasion: "weekend",
    });

    expect(edited.occasion).toBe("weekend");
    expect(edited.estimatedFields).toEqual(["prepTimeMinutes"]);

    const unchanged = await updateRecipeContent(await memberReq(), recipe.id, recipeContentFromDoc(edited));
    expect(unchanged.estimatedFields).toEqual(["prepTimeMinutes"]);
  });

  it("compares diets as a set", () => {
    const stored = normalizeRecipeContent({ ...pasta, diets: ["vegan", "vegetarian"] });
    const saved = normalizeRecipeContent({ ...pasta, diets: ["vegetarian", "vegan"] });

    expect(keptEstimates(stored, saved, ["diets"])).toEqual(["diets"]);
    expect(keptEstimates(stored, { ...saved, diets: [] }, ["diets"])).toEqual([]);
  });
});

describe("npm run recipes:estimate", () => {
  it("fills only missing values once, and skips Recipes without content", async () => {
    const membership = (await payload.find({ collection: "household-memberships", limit: 1 })).docs[0];
    const household = { id: Number(typeof membership.household === "object" ? membership.household.id : membership.household) };
    const create = async (key: string, data: Record<string, unknown>) => {
      const source = await payload.create({
        collection: "sources",
        data: {
          household: household.id,
          identityKey: `${household.id}:https://example.com/${key}`,
          normalizedUrl: `https://example.com/${key}`,
          url: `https://example.com/${key}`,
        },
      });
      return payload.create({
        collection: "recipes",
        data: {
          household: household.id,
          source: source.id,
          addedBy: membership.id,
          titleLookupStatus: "succeeded",
          ...data,
        } as Omit<Recipe, "id" | "createdAt" | "updatedAt">,
      });
    };
    const stored = await create("stored-pasta", { ...pasta, linkOnly: false, servings: 3 });
    const linkOnly = await create("stored-link", { title: "Just a link", linkOnly: true });
    const classify = vi.fn(async () => ({
      tags: [],
      estimates: { servings: 8, prepTimeMinutes: 10, cookTimeMinutes: 12, totalTimeMinutes: 22, occasion: "weekday" as const },
    }));

    const first = await estimateStoredRecipes(payload, { classify });
    const filled = await payload.findByID({ collection: "recipes", id: stored.id });
    const untouched = await payload.findByID({ collection: "recipes", id: linkOnly.id });

    expect(first).toMatchObject({ calls: 1, estimated: 1 });
    expect(filled).toMatchObject({
      servings: 3,
      prepTimeMinutes: 10,
      totalTimeMinutes: 22,
      occasion: "weekday",
    });
    expect(filled.difficulty ?? null).toBeNull();
    expect(filled.estimatedFields).toEqual([
      "prepTimeMinutes",
      "cookTimeMinutes",
      "totalTimeMinutes",
      "occasion",
    ]);
    expect(untouched.estimatesCheckedAt ?? null).toBeNull();

    const second = await estimateStoredRecipes(payload, { classify });
    expect(second.calls).toBe(0);
    expect(classify).toHaveBeenCalledTimes(1);
  });
});
