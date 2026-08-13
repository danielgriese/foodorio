import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";

import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { confirmCooking } from "../../src/recipes/cookings";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import {
  listRecipeLibrary,
  saveSourceUrl,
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
