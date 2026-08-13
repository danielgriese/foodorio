import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";

import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { confirmCooking } from "../../src/recipes/cookings";
import {
  listRecipeLibrary,
  saveSourceUrl,
  setRecipeJudgment,
} from "../../src/recipes/recipe-library";
import { startTryQueueVisit } from "../../src/recipes/try-queue-visits";

const databasePath = `./foodorio-recipe-judgments-test-${randomUUID()}.db`;
process.env.DATABASE_URL = `file:${databasePath}`;
process.env.PAYLOAD_SECRET = "ticket-27-integration-test-secret";

let payload: Payload;
let alex: TypedUser;
let sam: TypedUser;

beforeAll(async () => {
  const [{ default: config }, { getPayload }] = await Promise.all([
    import("../../src/payload.config"),
    import("payload"),
  ]);

  payload = await getPayload({ config });
  await payload.create({
    collection: "users",
    data: {
      email: "operator@example.test",
      password: "operator-test-password",
    },
  });
  await provisionTrialHousehold(payload, {
    origin: "http://localhost:3000",
    accessKeys: {
      alex: "trial-access-alex",
      sam: "trial-access-sam",
    },
  });

  const [alexLogin, samLogin] = await Promise.all([
    payload.login({
      collection: "product-accesses",
      data: {
        username: "trial-member-alex-access",
        password: "trial-access-alex",
      },
    }),
    payload.login({
      collection: "product-accesses",
      data: {
        username: "trial-member-sam-access",
        password: "trial-access-sam",
      },
    }),
  ]);

  if (!alexLogin.user || !samLogin.user) {
    throw new Error("Expected both trial members to authenticate.");
  }

  alex = alexLogin.user;
  sam = samLogin.user;
});

afterAll(async () => {
  await payload?.destroy();
  await Promise.all(
    [databasePath, `${databasePath}-shm`, `${databasePath}-wal`].map((path) =>
      unlink(path).catch(() => undefined),
    ),
  );
});

describe("Household Recipe judgments", () => {
  it("sets a never-cooked Recipe as Favorite and later returns it to neutral", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/independent-favorite",
    );

    await setRecipeJudgment(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      "favorite",
    );
    const favorites = await listRecipeLibrary(
      await createLocalReq({ user: alex }, payload),
      "favorites",
      "unused-favorites-visit",
    );

    expect(favorites.map(({ id }) => id)).toContain(recipe.id);

    await setRecipeJudgment(
      await createLocalReq({ user: alex }, payload),
      recipe.id,
      "neutral",
    );
    const revisedFavorites = await listRecipeLibrary(
      await createLocalReq({ user: sam }, payload),
      "favorites",
      "unused-revised-favorites-visit",
    );

    expect(revisedFavorites.map(({ id }) => id)).not.toContain(recipe.id);
  });

  it("restores a cooked Discarded Recipe without rewriting its Cooking history", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/cooked-discarded",
    );
    await confirmCooking(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      "Europe/Brussels",
    );

    await setRecipeJudgment(
      await createLocalReq({ user: alex }, payload),
      recipe.id,
      "discarded",
    );
    const tryRequest = await createLocalReq({ user: sam }, payload);
    await startTryQueueVisit(tryRequest, "cooked-discarded-try-visit");
    const [discarded, allRecipes, tryRecipes, cookedRecently] =
      await Promise.all([
      listRecipeLibrary(
        await createLocalReq({ user: sam }, payload),
        "discarded",
        "unused-discarded-visit",
      ),
      listRecipeLibrary(
        await createLocalReq({ user: sam }, payload),
        "all",
        "unused-all-visit",
      ),
      listRecipeLibrary(tryRequest, "try", "cooked-discarded-try-visit"),
        listRecipeLibrary(
          await createLocalReq({ user: sam }, payload),
          "cookedRecently",
          "unused-discarded-cooked-visit",
        ),
      ]);

    expect(discarded.map(({ id }) => id)).toContain(recipe.id);
    expect(allRecipes.map(({ id }) => id)).toContain(recipe.id);
    expect(tryRecipes.map(({ id }) => id)).not.toContain(recipe.id);
    expect(cookedRecently.map(({ id }) => id)).not.toContain(recipe.id);

    await setRecipeJudgment(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      "neutral",
    );
    const [restored, cookings, restoredCookedRecently] = await Promise.all([
      payload.findByID({
        collection: "recipes",
        id: recipe.id,
        user: alex,
        overrideAccess: false,
      }),
      payload.find({
        collection: "cookings",
        where: { recipe: { equals: recipe.id } },
        pagination: false,
        user: alex,
        overrideAccess: false,
      }),
      listRecipeLibrary(
        await createLocalReq({ user: alex }, payload),
        "cookedRecently",
        "unused-restored-cooked-visit",
      ),
    ]);

    expect(restored).toMatchObject({
      inTryQueue: false,
      judgment: "neutral",
    });
    expect(cookings.docs).toHaveLength(1);
    expect(restoredCookedRecently.map(({ id }) => id)).toContain(recipe.id);
  });

  it("restores a never-cooked Discarded Recipe to the Try queue", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/never-cooked-discarded",
    );

    const discarded = await setRecipeJudgment(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      "discarded",
    );

    expect(discarded).toMatchObject({
      inTryQueue: false,
      judgment: "discarded",
    });

    const restored = await setRecipeJudgment(
      await createLocalReq({ user: alex }, payload),
      recipe.id,
      "neutral",
    );

    expect(restored).toMatchObject({
      inTryQueue: true,
      judgment: "neutral",
    });
  });

  it("keeps a Recipe out of Try when restoration races its first Cooking", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/concurrent-restoration",
    );
    await setRecipeJudgment(
      await createLocalReq({ user: alex }, payload),
      recipe.id,
      "discarded",
    );

    const actions = [
      async () =>
        setRecipeJudgment(
        await createLocalReq({ user: alex }, payload),
        recipe.id,
        "neutral",
      ),
      async () =>
        confirmCooking(
        await createLocalReq({ user: sam }, payload),
        recipe.id,
        "Europe/Brussels",
      ),
    ];
    const concurrentResults = await Promise.allSettled(
      actions.map((action) => action()),
    );
    expect(concurrentResults.every(({ status }) => status === "fulfilled")).toBe(
      true,
    );

    const [restored, cookings] = await Promise.all([
      payload.findByID({
        collection: "recipes",
        id: recipe.id,
        user: alex,
        overrideAccess: false,
      }),
      payload.count({
        collection: "cookings",
        where: { recipe: { equals: recipe.id } },
        user: alex,
        overrideAccess: false,
      }),
    ]);

    expect(restored).toMatchObject({
      inTryQueue: false,
      judgment: "neutral",
    });
    expect(cookings.totalDocs).toBe(1);
  });

  it("rejects judgment changes to another Household's Recipe", async () => {
    const otherHousehold = await payload.create({
      collection: "households",
      data: { provisioningKey: `ticket-27-household-${randomUUID()}` },
    });
    const otherMembership = await payload.create({
      collection: "household-memberships",
      data: {
        provisioningKey: `ticket-27-member-${randomUUID()}`,
        displayName: "Morgan",
        household: otherHousehold.id,
      },
    });
    const otherSource = await payload.create({
      collection: "sources",
      data: {
        household: otherHousehold.id,
        identityKey: "prepared-by-hook",
        normalizedUrl: "prepared-by-hook",
        url: "https://other.example/judgment",
      },
    });
    const otherRecipe = await payload.create({
      collection: "recipes",
      data: {
        addedBy: otherMembership.id,
        household: otherHousehold.id,
        inTryQueue: true,
        judgment: "neutral",
        source: otherSource.id,
        title: "Other Household Recipe",
        titleLookupStatus: "succeeded",
      },
    });

    await expect(
      setRecipeJudgment(
        await createLocalReq({ user: alex }, payload),
        otherRecipe.id,
        "discarded",
      ),
    ).rejects.toThrow();

    expect(
      await payload.findByID({
        collection: "recipes",
        id: otherRecipe.id,
      }),
    ).toMatchObject({ inTryQueue: true, judgment: "neutral" });
  });

  it("requires member and trusted lifecycle writes to use the Recipe-library operation", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/protected-lifecycle",
    );

    await expect(
      payload.update({
        collection: "recipes",
        id: recipe.id,
        data: { judgment: "discarded" },
        user: alex,
        overrideAccess: false,
      }),
    ).rejects.toThrow(
      "Recipe lifecycle changes must use the Recipe-library operation.",
    );
    await expect(
      payload.update({
        collection: "recipes",
        id: recipe.id,
        data: { inTryQueue: false },
      }),
    ).rejects.toThrow(
      "Recipe lifecycle changes must use the Recipe-library operation.",
    );
  });

  it("enforces Recipe relationship invariants for trusted writes", async () => {
    const households = await payload.find({
      collection: "households",
      pagination: false,
    });
    const memberships = await payload.find({
      collection: "household-memberships",
      pagination: false,
    });
    const firstHousehold = households.docs[0];
    const otherHousehold = households.docs.find(
      ({ id }) => id !== firstHousehold?.id,
    );
    const firstMembership = memberships.docs.find(
      ({ household }) =>
        (typeof household === "object" ? household.id : household) ===
        firstHousehold?.id,
    );

    if (!firstHousehold || !otherHousehold || !firstMembership) {
      throw new Error("Expected two Households and one first-Household member.");
    }

    const otherSource = await payload.create({
      collection: "sources",
      data: {
        household: otherHousehold.id,
        identityKey: "prepared-by-hook",
        normalizedUrl: "prepared-by-hook",
        url: "https://other.example/trusted-cross-relationship",
      },
    });

    await expect(
      payload.create({
        collection: "recipes",
        data: {
          addedBy: firstMembership.id,
          household: firstHousehold.id,
          inTryQueue: true,
          judgment: "neutral",
          source: otherSource.id,
          title: "Invalid trusted Recipe",
          titleLookupStatus: "succeeded",
        },
      }),
    ).rejects.toThrow(
      "A Recipe and its Source must belong to the same Household.",
    );
  });
});
