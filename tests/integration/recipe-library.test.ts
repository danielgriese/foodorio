import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";

import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import {
  listRecipeLibrary,
  saveSourceUrl,
} from "../../src/recipes/recipe-library";

const databasePath = `./foodorio-recipe-library-test-${randomUUID()}.db`;
process.env.DATABASE_URL = `file:${databasePath}`;
process.env.PAYLOAD_SECRET = "ticket-23-integration-test-secret";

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

  const login = await payload.login({
    collection: "product-accesses",
    data: {
      username: "trial-member-alex-access",
      password: "trial-access-alex",
    },
  });

  if (!login.user) {
    throw new Error("Expected Alex's trial access to authenticate.");
  }

  alex = login.user;
});

afterAll(async () => {
  await payload?.destroy();
  await Promise.all(
    [databasePath, `${databasePath}-shm`, `${databasePath}-wal`].map((path) =>
      unlink(path).catch(() => undefined),
    ),
  );
});

describe("Recipe library", () => {
  it("saves one durable Try Recipe for equivalent Source URLs", async () => {
    const firstRequest = await createLocalReq({ user: alex }, payload);
    const first = await saveSourceUrl(
      firstRequest,
      "HTTPS://Example.com/dinner/?b=2&utm_source=share&a=1#method",
    );
    const duplicateRequest = await createLocalReq({ user: alex }, payload);
    const duplicate = await saveSourceUrl(
      duplicateRequest,
      "https://example.com/dinner?a=1&b=2",
    );

    expect(duplicate.id).toBe(first.id);
    expect(first.inTryQueue).toBe(true);
    expect(first.source).toMatchObject({
      normalizedUrl: "https://example.com/dinner?a=1&b=2",
      url: "HTTPS://Example.com/dinner/?b=2&utm_source=share&a=1#method",
    });

    const [sources, recipes] = await Promise.all([
      payload.find({
        collection: "sources",
        user: alex,
        overrideAccess: false,
      }),
      payload.find({
        collection: "recipes",
        user: alex,
        overrideAccess: false,
      }),
    ]);

    expect(sources.totalDocs).toBe(1);
    expect(recipes.totalDocs).toBe(1);
  });

  it("saves a valid Source URL with undecodable path bytes", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://example.com/recipe-%FF",
    );

    expect(recipe.title).toBe("recipe %FF · example.com");
  });

  it("shows non-deleted Recipes newest-first in shared Try and All views", async () => {
    const first = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/older",
    );
    await new Promise((resolve) => setTimeout(resolve, 5));
    const newest = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/newest",
    );
    const samLogin = await payload.login({
      collection: "product-accesses",
      data: {
        username: "trial-member-sam-access",
        password: "trial-access-sam",
      },
    });

    if (!samLogin.user) {
      throw new Error("Expected Sam's trial access to authenticate.");
    }

    const samRequest = await createLocalReq({ user: samLogin.user }, payload);
    const tryRecipes = await listRecipeLibrary(samRequest, "try");

    expect(tryRecipes.findIndex(({ id }) => id === newest.id)).toBeLessThan(
      tryRecipes.findIndex(({ id }) => id === first.id),
    );

    await payload.delete({
      collection: "recipes",
      id: first.id,
      user: alex,
      overrideAccess: false,
    });

    const allRecipes = await listRecipeLibrary(
      await createLocalReq({ user: samLogin.user }, payload),
      "all",
    );

    expect(allRecipes.map(({ id }) => id)).toContain(newest.id);
    expect(allRecipes.map(({ id }) => id)).not.toContain(first.id);
  });

  it("retrieves every Recipe when the library exceeds one Payload page", async () => {
    const recipeIds: number[] = [];

    for (let index = 0; index < 101; index += 1) {
      const recipe = await saveSourceUrl(
        await createLocalReq({ user: alex }, payload),
        `https://many.example/recipe-${index}`,
      );
      recipeIds.push(recipe.id);
    }

    const allRecipes = await listRecipeLibrary(
      await createLocalReq({ user: alex }, payload),
      "all",
    );
    const listedIds = new Set(allRecipes.map(({ id }) => id));

    expect(recipeIds.every((id) => listedIds.has(id))).toBe(true);
  });

  it("lets either Household member update a shared Recipe", async () => {
    const sharedRecipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/shared-edit",
    );
    const samLogin = await payload.login({
      collection: "product-accesses",
      data: {
        username: "trial-member-sam-access",
        password: "trial-access-sam",
      },
    });

    if (!samLogin.user) {
      throw new Error("Expected Sam's trial access to authenticate.");
    }

    const updated = await payload.update({
      collection: "recipes",
      id: sharedRecipe.id,
      data: { title: "Updated together" },
      user: samLogin.user,
      overrideAccess: false,
    });

    expect(updated.title).toBe("Updated together");
  });

  it("isolates Source and Recipe CRUD and relationships between Households", async () => {
    const otherHousehold = await payload.create({
      collection: "households",
      data: { provisioningKey: `ticket-23-household-${randomUUID()}` },
    });
    const otherMembership = await payload.create({
      collection: "household-memberships",
      data: {
        provisioningKey: `ticket-23-member-${randomUUID()}`,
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
        url: "https://other.example/secret",
      },
    });
    const otherRecipe = await payload.create({
      collection: "recipes",
      data: {
        household: otherHousehold.id,
        source: otherSource.id,
        title: "Other Household Recipe",
        titleLookupStatus: "succeeded",
        inTryQueue: true,
        addedBy: otherMembership.id,
      },
    });
    const memberOperation = { user: alex, overrideAccess: false } as const;

    await expect(
      payload.findByID({
        collection: "sources",
        id: otherSource.id,
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.findByID({
        collection: "recipes",
        id: otherRecipe.id,
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.update({
        collection: "sources",
        id: otherSource.id,
        data: {},
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.update({
        collection: "recipes",
        id: otherRecipe.id,
        data: { title: "Leaked" },
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.delete({
        collection: "sources",
        id: otherSource.id,
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.delete({
        collection: "recipes",
        id: otherRecipe.id,
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.create({
        collection: "sources",
        data: {
          household: otherHousehold.id,
          identityKey: "cross-household",
          normalizedUrl: "cross-household",
          url: "https://cross.example/source",
        },
        ...memberOperation,
      }),
    ).rejects.toThrow();

    await expect(
      payload.create({
        collection: "recipes",
        data: {
          household: otherHousehold.id,
          source: otherSource.id,
          title: "Cross-related Recipe",
          titleLookupStatus: "succeeded",
          inTryQueue: true,
          addedBy: otherMembership.id,
        },
        ...memberOperation,
      }),
    ).rejects.toThrow();

    const removable = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/removable",
    );
    const removableSourceId =
      typeof removable.source === "object"
        ? removable.source.id
        : removable.source;

    await expect(
      payload.delete({
        collection: "sources",
        id: removableSourceId,
        ...memberOperation,
      }),
    ).rejects.toThrow("A Source in use by a Recipe cannot be deleted.");

    await payload.delete({
      collection: "recipes",
      id: removable.id,
      ...memberOperation,
    });

    expect(
      await payload.findByID({
        collection: "sources",
        id: removableSourceId,
        ...memberOperation,
      }),
    ).toMatchObject({ id: removableSourceId });

    const sameUrlOtherHousehold = await payload.create({
      collection: "sources",
      data: {
        household: otherHousehold.id,
        identityKey: "ignored-by-source-hook",
        normalizedUrl: "ignored-by-source-hook",
        url: "https://recipes.example/removable",
      },
    });

    expect(sameUrlOtherHousehold.id).not.toBe(removableSourceId);
    expect(sameUrlOtherHousehold.normalizedUrl).toBe(
      "https://recipes.example/removable",
    );
  });
});
