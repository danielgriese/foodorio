import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  completeDraftExtraction,
  configureCaptureExtraction,
  confirmCapture,
  updateRecipeContent,
} from "../../src/capture/capture-drafts";
import {
  createManualRecipe,
  setCaptureDishPhoto,
  submitPhotoCapture,
} from "../../src/capture/capture-inputs";
import { extractRecipe } from "../../src/extraction";
import type { MemberPhotoUpload } from "../../src/media/media-storage";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { removeRecipeImage, setRecipePhoto } from "../../src/recipes/recipe-photo";

await createPostgresTestDatabase("foodorio_photo_capture_test");
process.env.PAYLOAD_SECRET = "photo-capture-integration-test-secret";

let payload: Payload;
let alex: TypedUser;
let isolation: { householdId: number; membershipId: number };

const soup = {
  title: "Tomato soup",
  ingredients: [{ original: "1 kg tomatoes" }],
  steps: [{ text: "Simmer and blend." }],
};

async function photo(name: string, color: string): Promise<MemberPhotoUpload> {
  const data = await sharp({
    create: { width: 40, height: 30, channels: 3, background: color },
  })
    .jpeg()
    .toBuffer();
  return { data, mimeType: "image/jpeg", name };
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
  const trial = await provisionTrialHousehold(payload, {
    origin: "http://localhost:3000",
    accessKeys: { alex: "photo-access-alex", sam: "photo-access-sam" },
  });
  isolation = {
    householdId: Number(trial.isolationFixture.householdId),
    membershipId: Number(trial.isolationFixture.membership.id),
  };

  const login = await payload.login({
    collection: "product-accesses",
    data: { username: "trial-member-alex-access", password: "photo-access-alex" },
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
const idOf = (value: number | { id: number } | null | undefined) =>
  value == null ? null : typeof value === "object" ? value.id : value;

async function draftOf(draftId: number) {
  return payload.findByID({ collection: "capture-drafts", id: draftId, depth: 0 });
}

async function extract(draftId: number, dishPhotoIndex: number | null, attempt = 1) {
  await completeDraftExtraction(await trustedReq(), draftId, attempt, {
    ok: true,
    content: soup,
    imageId: null,
    method: "model-assisted",
    warnings: [],
    dishPhotoIndex,
  });
}

describe("Photo Capture dish photo", () => {
  it("keeps a separate dish photo out of the pages and makes it the Recipe image", async () => {
    const { draftId } = await submitPhotoCapture(
      await memberReq(),
      [await photo("page-1.jpg", "#eeeeee"), await photo("page-2.jpg", "#dddddd")],
      await photo("dish.jpg", "#cc4422"),
    );
    const created = await draftOf(draftId!);
    const dishId = idOf(created.image);

    expect(created.photos).toHaveLength(2);
    expect(dishId).toEqual(expect.any(Number));
    expect(created.photos?.map(idOf)).not.toContain(dishId);

    // The member's dish photo wins over a model suggestion.
    await extract(draftId!, 1);
    expect(idOf((await draftOf(draftId!)).image)).toBe(dishId);

    const recipe = await confirmCapture(await memberReq(), draftId!, soup, {
      addToTryQueue: true,
      heroPhotoId: dishId,
    });
    expect(idOf(recipe.image)).toBe(dishId);
  });

  it("preselects the page photo the model recognized as the dish, and none otherwise", async () => {
    const pages = [await photo("page.jpg", "#eeeeee"), await photo("food.jpg", "#aa3311")];
    const first = await submitPhotoCapture(await memberReq(), pages);
    const firstDraft = await draftOf(first.draftId!);

    expect(firstDraft.image).toBeNull();
    await extract(first.draftId!, 1);
    expect(idOf((await draftOf(first.draftId!)).image)).toBe(idOf(firstDraft.photos![1]));

    const second = await submitPhotoCapture(await memberReq(), pages);
    await extract(second.draftId!, null);
    expect((await draftOf(second.draftId!)).image).toBeNull();
  });

  it("adds a dish photo or crop in review and accepts it as the Recipe image", async () => {
    const { draftId } = await submitPhotoCapture(await memberReq(), [
      await photo("page.jpg", "#eeeeee"),
    ]);
    await extract(draftId!, null);

    const cropId = await setCaptureDishPhoto(
      await memberReq(),
      draftId!,
      await photo("crop.jpg", "#bb5500"),
    );
    expect(idOf((await draftOf(draftId!)).image)).toBe(cropId);

    await expect(
      confirmCapture(await memberReq(), draftId!, soup, { addToTryQueue: false, heroPhotoId: 999_999 }),
    ).rejects.toThrow("one of this Capture's photos");

    const recipe = await confirmCapture(await memberReq(), draftId!, soup, {
      addToTryQueue: false,
      heroPhotoId: cropId,
    });
    expect(idOf(recipe.image)).toBe(cropId);
  });

  it("sets, keeps, and removes a member photo on Recipe edit, only in the own Household", async () => {
    const recipe = await createManualRecipe(await memberReq(), soup, { addToTryQueue: false });
    const mediaId = await setRecipePhoto(await memberReq(), recipe.id, await photo("cooked.jpg", "#993300"));

    // Saving the edit form with an empty Image URL keeps the member photo.
    const saved = await updateRecipeContent(await memberReq(), recipe.id, { ...soup, imageUrl: null });
    expect(idOf(saved.image)).toBe(mediaId);

    await removeRecipeImage(await memberReq(), recipe.id);
    expect(
      (await payload.findByID({ collection: "recipes", id: recipe.id, depth: 0 })).image,
    ).toBeNull();

    const source = await payload.create({
      collection: "sources",
      data: { household: isolation.householdId, kind: "manual", identityKey: "" },
    });
    const foreign = await payload.create({
      collection: "recipes",
      data: {
        title: "Other Household Recipe",
        household: isolation.householdId,
        addedBy: isolation.membershipId,
        source: source.id,
        inTryQueue: false,
        judgment: "neutral",
        titleLookupStatus: "succeeded",
      },
    });
    await expect(
      setRecipePhoto(await memberReq(), foreign.id, await photo("x.jpg", "#000000")),
    ).rejects.toThrow();
    expect(
      (await payload.findByID({ collection: "recipes", id: foreign.id, depth: 0 })).image ?? null,
    ).toBeNull();
  });

  it("passes the recognized dish photo through extraction", async () => {
    const extraction = await extractRecipe(
      { kind: "images", images: [] },
      [
        {
          name: "fake-photos",
          matches: () => true,
          extract: async () => ({
            content: soup,
            warnings: [],
            method: "model-assisted",
            classified: true,
            dishPhotoIndex: 1,
          }),
        },
      ],
    );

    expect(extraction.dishPhotoIndex).toBe(1);
  });
});
