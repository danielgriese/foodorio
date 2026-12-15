import { randomUUID } from "node:crypto";

import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import {
  listRecipeLibrary,
  saveSourceUrl,
} from "../../src/recipes/recipe-library";
import {
  allocateTryQueueDiscoverySequence,
  startTryQueueVisit,
} from "../../src/recipes/try-queue-visits";

await createPostgresTestDatabase("foodorio_recipe_library_test");
process.env.PAYLOAD_SECRET = "ticket-23-integration-test-secret";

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

  sam = samLogin.user;
});

afterAll(async () => {
  await payload?.destroy();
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

  it("marks another member's additions unseen for one Try queue visit", async () => {
    const alexRecipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/alex-unseen",
    );
    const samRecipe = await saveSourceUrl(
      await createLocalReq({ user: sam }, payload),
      "https://recipes.example/sam-seen",
    );

    const firstVisitRequest = await createLocalReq({ user: sam }, payload);
    await startTryQueueVisit(firstVisitRequest, "sam-visit-one");
    const firstVisit = await listRecipeLibrary(
      firstVisitRequest,
      "try",
      "sam-visit-one",
    );

    expect(firstVisit.find(({ id }) => id === alexRecipe.id)?.unseen).toBe(true);
    expect(firstVisit.find(({ id }) => id === samRecipe.id)?.unseen).toBe(false);
    expect(firstVisit.every((recipe) => !("addedBy" in recipe))).toBe(true);

    await payload.update({
      collection: "recipes",
      id: alexRecipe.id,
      data: { title: "Alex edited this later" },
      user: alex,
      overrideAccess: false,
    });
    await expect(
      payload.update({
        collection: "recipes",
        id: alexRecipe.id,
        data: { tryQueueDiscoverySequence: 999_999 },
        user: alex,
        overrideAccess: false,
      }),
    ).rejects.toThrow("A Recipe's Try queue discovery sequence cannot change.");
    const addedDuringVisit = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/added-during-sam-visit",
    );

    const sameVisitRequest = await createLocalReq({ user: sam }, payload);
    await startTryQueueVisit(sameVisitRequest, "sam-visit-one");
    const sameVisit = await listRecipeLibrary(
      sameVisitRequest,
      "try",
      "sam-visit-one",
    );
    const followingVisitRequest = await createLocalReq({ user: sam }, payload);
    await startTryQueueVisit(followingVisitRequest, "sam-visit-two");
    const followingVisit = await listRecipeLibrary(
      followingVisitRequest,
      "try",
      "sam-visit-two",
    );

    expect(sameVisit.find(({ id }) => id === alexRecipe.id)?.unseen).toBe(true);
    expect(sameVisit.find(({ id }) => id === addedDuringVisit.id)?.unseen).toBe(
      true,
    );
    expect(followingVisit.find(({ id }) => id === alexRecipe.id)?.unseen).toBe(
      false,
    );
    expect(
      followingVisit.find(({ id }) => id === addedDuringVisit.id)?.unseen,
    ).toBe(false);
  });

  it("keeps the Try queue readable when another tab starts a newer visit", async () => {
    const recipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/two-tabs",
    );
    await startTryQueueVisit(await createLocalReq({ user: sam }, payload), "older-tab");
    await startTryQueueVisit(await createLocalReq({ user: sam }, payload), "newer-tab");

    const recipes = await listRecipeLibrary(
      await createLocalReq({ user: sam }, payload),
      "try",
      "older-tab",
    );
    expect(recipes.find(({ id }) => id === recipe.id)).toMatchObject({ unseen: false });
  });

  it("keeps Try queue visit state private to the authenticated membership", async () => {
    const otherHousehold = await payload.create({
      collection: "households",
      data: { provisioningKey: `ticket-25-household-${randomUUID()}` },
    });
    const otherMembership = await payload.create({
      collection: "household-memberships",
      data: {
        provisioningKey: `ticket-25-member-${randomUUID()}`,
        displayName: "Morgan",
        household: otherHousehold.id,
        tryQueueVisitId: "other-household-visit",
        tryQueueSeenThroughSequence: 777,
      },
    });

    const samVisitRequest = await createLocalReq({ user: sam }, payload);
    await startTryQueueVisit(samVisitRequest, "private-sam-visit");
    await listRecipeLibrary(
      samVisitRequest,
      "try",
      "private-sam-visit",
    );

    expect(
      await payload.findByID({
        collection: "household-memberships",
        id: otherMembership.id,
      }),
    ).toMatchObject({
      tryQueueSeenThroughSequence: 777,
      tryQueueVisitId: "other-household-visit",
    });

    const visibleMemberships = await payload.find({
      collection: "household-memberships",
      pagination: false,
      user: sam,
      overrideAccess: false,
    });

    expect(visibleMemberships.docs).not.toHaveLength(0);
    expect(
      visibleMemberships.docs.every(
        (membership) =>
          membership.tryQueueVisitId === undefined &&
          membership.tryQueueUnseenAfterSequence === undefined &&
          membership.tryQueueSeenThroughSequence === undefined,
      ),
    ).toBe(true);
  });

  it("assigns and protects discovery sequence for member Local API writes", async () => {
    const [households, memberships] = await Promise.all([
      payload.find({
        collection: "households",
        user: alex,
        overrideAccess: false,
      }),
      payload.find({
        collection: "household-memberships",
        user: alex,
        overrideAccess: false,
      }),
    ]);
    const household = households.docs[0];
    const alexMembership = memberships.docs.find(
      ({ displayName }) => displayName === "Alex",
    );

    if (!household || !alexMembership) {
      throw new Error("Expected Alex's active Household membership.");
    }

    const source = await payload.create({
      collection: "sources",
      data: {
        household: household.id,
        identityKey: "member-cannot-choose",
        normalizedUrl: "member-cannot-choose",
        url: "https://recipes.example/member-cannot-choose-sequence",
      },
      user: alex,
      overrideAccess: false,
    });
    const recipe = await payload.create({
      collection: "recipes",
      data: {
        addedBy: alexMembership.id,
        household: household.id,
        inTryQueue: true,
        judgment: "neutral",
        source: source.id,
        title: "Server assigned",
        titleLookupStatus: "succeeded",
        tryQueueDiscoverySequence: 999_999,
      },
      showHiddenFields: true,
      user: alex,
      overrideAccess: false,
    });

    expect(recipe.tryQueueDiscoverySequence).not.toBe(999_999);
    await expect(
      payload.update({
        collection: "recipes",
        id: recipe.id,
        data: { tryQueueDiscoverySequence: 999_999 },
        user: alex,
        overrideAccess: false,
      }),
    ).rejects.toThrow("A Recipe's Try queue discovery sequence cannot change.");
  });

  it("retries discovery sequence allocation after a concurrent claim", async () => {
    const households = await payload.find({
      collection: "households",
      user: alex,
      overrideAccess: false,
    });
    const household = households.docs[0];

    if (!household) {
      throw new Error("Expected Alex's active Household.");
    }

    const before = await payload.findByID({
      collection: "households",
      id: household.id,
      showHiddenFields: true,
    });
    const originalUpdate = payload.update.bind(payload);
    let simulateConcurrentClaim = true;
    payload.update = async (options) => {
      if (
        simulateConcurrentClaim &&
        options.collection === "households" &&
        "where" in options
      ) {
        simulateConcurrentClaim = false;
        await originalUpdate({
          collection: "households",
          id: household.id,
          data: {
            lastTryQueueDiscoverySequence:
              (before.lastTryQueueDiscoverySequence ?? 0) + 1,
          },
        });
      }

      if ("where" in options && options.where) {
        return originalUpdate(options);
      }

      return originalUpdate(options);
    };

    try {
      const allocated = await allocateTryQueueDiscoverySequence(
        await createLocalReq({ user: alex }, payload),
      );

      expect(allocated).toBe((before.lastTryQueueDiscoverySequence ?? 0) + 2);
    } finally {
      payload.update = originalUpdate;
    }
  });

  it("marks a replacement Recipe unseen after deleting the prior Recipe", async () => {
    const deletedRecipe = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/deleted-highest-id",
    );
    const firstVisitRequest = await createLocalReq({ user: sam }, payload);
    await startTryQueueVisit(firstVisitRequest, "recipe-id-reuse-one");
    await listRecipeLibrary(firstVisitRequest, "try", "recipe-id-reuse-one");

    await payload.delete({
      collection: "recipes",
      id: deletedRecipe.id,
      user: alex,
      overrideAccess: false,
    });
    const replacement = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/reused-highest-id",
    );

    expect(replacement.id).not.toBe(deletedRecipe.id);

    const followingVisitRequest = await createLocalReq({ user: sam }, payload);
    await startTryQueueVisit(followingVisitRequest, "recipe-id-reuse-two");
    const followingVisit = await listRecipeLibrary(
      followingVisitRequest,
      "try",
      "recipe-id-reuse-two",
    );

    expect(followingVisit.find(({ id }) => id === replacement.id)?.unseen).toBe(
      true,
    );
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
    await startTryQueueVisit(samRequest, "newest-first-visit");
    const tryRecipes = await listRecipeLibrary(
      samRequest,
      "try",
      "newest-first-visit",
    );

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
      "all-recipes-visit",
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
      "large-library-visit",
    );
    const listedIds = new Set(allRecipes.map(({ id }) => id));

    expect(recipeIds.every((id) => listedIds.has(id))).toBe(true);
    // 101 sequential saves take 1.5 s alone and 3 to 4.5 s while the other
    // test files run, too close to the 5 s default.
  }, 30_000);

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
        judgment: "neutral",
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
          judgment: "neutral",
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
