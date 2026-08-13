import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";

import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  confirmCooking,
  undoCooking,
} from "../../src/recipes/cookings";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import {
  listRecipeLibrary,
  saveSourceUrl,
  setRecipeJudgment,
} from "../../src/recipes/recipe-library";

const databasePath = `./foodorio-cookings-test-${randomUUID()}.db`;
process.env.DATABASE_URL = `file:${databasePath}`;
process.env.PAYLOAD_SECRET = "ticket-26-integration-test-secret";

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

describe("Household Cookings", () => {
  it("lets another Household member confirm a first Cooking on their local date", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/shared-cooking",
    );
    const timeZone = "Pacific/Kiritimati";

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-08-12T12:30:00.000Z"));
    const cooking = await confirmCooking(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      timeZone,
    ).finally(() => vi.useRealTimers());

    expect(cooking.cookedOn).toBe("2026-08-13T00:00:00.000Z");
    expect(cooking).not.toHaveProperty("member");
    expect(cooking).not.toHaveProperty("participants");

    const [cookings, updatedRecipe] = await Promise.all([
      payload.find({
        collection: "cookings",
        user: sam,
        overrideAccess: false,
        pagination: false,
      }),
      payload.findByID({
        collection: "recipes",
        id: recipe.id,
        user: sam,
        overrideAccess: false,
      }),
    ]);

    expect(cookings.docs).toHaveLength(1);
    expect(cookings.docs[0]).toMatchObject({ id: cooking.id });
    expect(updatedRecipe.inTryQueue).toBe(false);
  });

  it("appends repeated Cookings and orders Recipes by latest Cooking", async () => {
    const alexRequest = await createLocalReq({ user: alex }, payload);
    const firstRecipe = await saveSourceUrl(
      alexRequest,
      "https://recipes.example/repeated-cooking",
    );
    const secondRecipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/recent-cooking",
    );

    await confirmCooking(
      await createLocalReq({ user: alex }, payload),
      firstRecipe.id,
      "Europe/Brussels",
    );
    await new Promise((resolve) => setTimeout(resolve, 5));
    await confirmCooking(
      await createLocalReq({ user: sam }, payload),
      secondRecipe.id,
      "Europe/Brussels",
    );
    await new Promise((resolve) => setTimeout(resolve, 5));
    await confirmCooking(
      await createLocalReq({ user: sam }, payload),
      firstRecipe.id,
      "Europe/Brussels",
    );

    const [firstRecipeCookings, cookedRecently] = await Promise.all([
      payload.find({
        collection: "cookings",
        where: { recipe: { equals: firstRecipe.id } },
        user: sam,
        overrideAccess: false,
        pagination: false,
      }),
      listRecipeLibrary(
        await createLocalReq({ user: sam }, payload),
        "cookedRecently",
        "unused-for-cooked-view",
      ),
    ]);

    expect(firstRecipeCookings.docs).toHaveLength(2);
    expect(
      cookedRecently.findIndex(({ id }) => id === firstRecipe.id),
    ).toBeLessThan(
      cookedRecently.findIndex(({ id }) => id === secondRecipe.id),
    );
  });

  it("undoes a first Cooking and restores its prior Try queue membership", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/undo-first-cooking",
    );
    const confirmation = await confirmCooking(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      "Europe/Brussels",
    );

    await undoCooking(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      confirmation.undoToken,
    );

    const [cookings, restoredRecipe] = await Promise.all([
      payload.find({
        collection: "cookings",
        where: { recipe: { equals: recipe.id } },
        user: sam,
        overrideAccess: false,
        pagination: false,
      }),
      payload.findByID({
        collection: "recipes",
        id: recipe.id,
        user: sam,
        overrideAccess: false,
      }),
    ]);

    expect(cookings.docs).toHaveLength(0);
    expect(restoredRecipe.inTryQueue).toBe(true);
  });

  it("undoes only the latest repeated Cooking without changing prior lifecycle data", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/undo-repeated-cooking",
    );
    const firstConfirmation = await confirmCooking(
      await createLocalReq({ user: alex }, payload),
      recipe.id,
      "Europe/Brussels",
    );
    await setRecipeJudgment(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      "favorite",
    );
    const repeatedConfirmation = await confirmCooking(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      "Europe/Brussels",
    );

    await expect(
      undoCooking(
        await createLocalReq({ user: alex }, payload),
        recipe.id,
        firstConfirmation.undoToken,
      ),
    ).rejects.toThrow("This Cooking can no longer be undone.");
    await undoCooking(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      repeatedConfirmation.undoToken,
    );

    const [cookings, unchangedRecipe] = await Promise.all([
      payload.find({
        collection: "cookings",
        where: { recipe: { equals: recipe.id } },
        user: sam,
        overrideAccess: false,
        pagination: false,
      }),
      payload.findByID({
        collection: "recipes",
        id: recipe.id,
        user: sam,
        overrideAccess: false,
      }),
    ]);

    expect(cookings.docs.map(({ id }) => id)).toEqual([firstConfirmation.id]);
    expect(unchangedRecipe).toMatchObject({
      inTryQueue: false,
      judgment: "favorite",
    });
    await expect(
      undoCooking(
        await createLocalReq({ user: sam }, payload),
        recipe.id,
        repeatedConfirmation.undoToken,
      ),
    ).rejects.toThrow("This Cooking can no longer be undone.");
  });

  it("rolls back a first Cooking when Try queue removal fails", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/atomic-cooking",
    );
    const originalUpdate = payload.update.bind(payload);
    payload.update = async (options) => {
      if (
        options.collection === "recipes" &&
        "id" in options &&
        options.id !== undefined
      ) {
        throw new Error("Try queue unavailable");
      }

      if ("where" in options && options.where) {
        return originalUpdate(options);
      }

      return originalUpdate(options);
    };

    try {
      await expect(
        confirmCooking(
          await createLocalReq({ user: sam }, payload),
          recipe.id,
          "Europe/Brussels",
        ),
      ).rejects.toThrow("Try queue unavailable");
    } finally {
      payload.update = originalUpdate;
    }

    const [cookings, unchangedRecipe] = await Promise.all([
      payload.find({
        collection: "cookings",
        where: { recipe: { equals: recipe.id } },
        user: sam,
        overrideAccess: false,
        pagination: false,
      }),
      payload.findByID({
        collection: "recipes",
        id: recipe.id,
        user: sam,
        overrideAccess: false,
      }),
    ]);

    expect(cookings.docs).toHaveLength(0);
    expect(unchangedRecipe.inTryQueue).toBe(true);
  });

  it("rolls back Cooking deletion when restoring Try queue membership fails", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/atomic-undo",
    );
    const confirmation = await confirmCooking(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      "Europe/Brussels",
    );
    const originalUpdate = payload.update.bind(payload);
    payload.update = async (options) => {
      if (
        options.collection === "recipes" &&
        "id" in options &&
        options.id !== undefined
      ) {
        throw new Error("Try queue restoration unavailable");
      }

      if ("where" in options && options.where) {
        return originalUpdate(options);
      }

      return originalUpdate(options);
    };

    try {
      await expect(
        undoCooking(
          await createLocalReq({ user: sam }, payload),
          recipe.id,
          confirmation.undoToken,
        ),
      ).rejects.toThrow("Try queue restoration unavailable");
    } finally {
      payload.update = originalUpdate;
    }

    const [cookingsAfterFailure, recipeAfterFailure] = await Promise.all([
      payload.find({
        collection: "cookings",
        where: { recipe: { equals: recipe.id } },
        user: sam,
        overrideAccess: false,
        pagination: false,
      }),
      payload.findByID({
        collection: "recipes",
        id: recipe.id,
        user: sam,
        overrideAccess: false,
      }),
    ]);

    expect(cookingsAfterFailure.docs.map(({ id }) => id)).toEqual([
      confirmation.id,
    ]);
    expect(recipeAfterFailure.inTryQueue).toBe(false);

    await undoCooking(
      await createLocalReq({ user: sam }, payload),
      recipe.id,
      confirmation.undoToken,
    );
    const [cookingsAfterRetry, recipeAfterRetry] = await Promise.all([
      payload.find({
        collection: "cookings",
        where: { recipe: { equals: recipe.id } },
        user: sam,
        overrideAccess: false,
        pagination: false,
      }),
      payload.findByID({
        collection: "recipes",
        id: recipe.id,
        user: sam,
        overrideAccess: false,
      }),
    ]);

    expect(cookingsAfterRetry.docs).toHaveLength(0);
    expect(recipeAfterRetry.inTryQueue).toBe(true);
  });

  it("rejects an Undo capability presented by another Household", async () => {
    const accessKey = randomUUID();
    const otherHousehold = await payload.create({
      collection: "households",
      data: { provisioningKey: `ticket-28-household-${randomUUID()}` },
    });
    const otherMembership = await payload.create({
      collection: "household-memberships",
      data: {
        provisioningKey: `ticket-28-member-${randomUUID()}`,
        displayName: "Morgan",
        household: otherHousehold.id,
      },
    });
    const username = `ticket-28-access-${randomUUID()}`;
    await payload.create({
      collection: "product-accesses",
      data: {
        provisioningKey: username,
        accessKey,
        username,
        password: accessKey,
        membership: otherMembership.id,
      },
    });
    const login = await payload.login({
      collection: "product-accesses",
      data: { username, password: accessKey },
    });

    if (!login.user) {
      throw new Error("Expected the other Household member to authenticate.");
    }

    const otherRequest = await createLocalReq({ user: login.user }, payload);
    const recipe = await saveSourceUrl(
      otherRequest,
      "https://other.example/protected-undo",
    );
    const confirmation = await confirmCooking(
      otherRequest,
      recipe.id,
      "Europe/Brussels",
    );

    await expect(
      undoCooking(
        await createLocalReq({ user: alex }, payload),
        recipe.id,
        confirmation.undoToken,
      ),
    ).rejects.toThrow();

    const protectedCookings = await payload.find({
      collection: "cookings",
      where: { recipe: { equals: recipe.id } },
      user: login.user,
      overrideAccess: false,
      pagination: false,
    });

    expect(protectedCookings.docs.map(({ id }) => id)).toEqual([
      confirmation.id,
    ]);
  });

  it("isolates Cooking operations and Recipe relationships by Household", async () => {
    const activeHouseholds = await payload.find({
      collection: "households",
      user: alex,
      overrideAccess: false,
      pagination: false,
    });
    const activeHousehold = activeHouseholds.docs[0];

    if (!activeHousehold) {
      throw new Error("Expected Alex's active Household.");
    }

    const otherHousehold = await payload.create({
      collection: "households",
      data: { provisioningKey: `ticket-26-household-${randomUUID()}` },
    });
    const otherMembership = await payload.create({
      collection: "household-memberships",
      data: {
        provisioningKey: `ticket-26-member-${randomUUID()}`,
        displayName: "Morgan",
        household: otherHousehold.id,
      },
    });
    const otherSource = await payload.create({
      collection: "sources",
      data: {
        household: otherHousehold.id,
        identityKey: "ignored-by-source-hook",
        normalizedUrl: "ignored-by-source-hook",
        url: "https://other.example/cooking",
      },
    });
    const otherRecipe = await payload.create({
      collection: "recipes",
      data: {
        addedBy: otherMembership.id,
        household: otherHousehold.id,
        inTryQueue: false,
        judgment: "neutral",
        source: otherSource.id,
        title: "Other Household Cooking",
        titleLookupStatus: "succeeded",
      },
    });
    const otherCooking = await payload.create({
      collection: "cookings",
      data: {
        cookedOn: "2026-08-12T00:00:00.000Z",
        household: otherHousehold.id,
        recipe: otherRecipe.id,
      },
    });
    const memberOperation = { user: alex, overrideAccess: false } as const;

    await expect(
      payload.create({
        collection: "cookings",
        data: {
          cookedOn: "2026-08-12T00:00:00.000Z",
          household: activeHousehold.id,
          recipe: otherRecipe.id,
        },
      }),
    ).rejects.toThrow(
      "A Cooking and its Recipe must belong to the same Household.",
    );

    await expect(
      payload.findByID({
        collection: "cookings",
        id: otherCooking.id,
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.update({
        collection: "cookings",
        id: otherCooking.id,
        data: {},
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.delete({
        collection: "cookings",
        id: otherCooking.id,
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.create({
        collection: "cookings",
        data: {
          cookedOn: "2026-08-12T00:00:00.000Z",
          household: activeHousehold.id,
          recipe: otherRecipe.id,
        },
        ...memberOperation,
      }),
    ).rejects.toThrow();
  });
});
