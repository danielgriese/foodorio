import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";

import type { Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";

const databasePath = `./foodorio-test-${randomUUID()}.db`;
process.env.DATABASE_URL = `file:${databasePath}`;
process.env.PAYLOAD_SECRET = "ticket-29-household-security-secret";

let payload: Payload;
let alex: NonNullable<Awaited<ReturnType<Payload["login"]>>["user"]>;
let trial: Awaited<ReturnType<typeof provisionTrialHousehold>>;
let otherHouseholdId: number;
let otherMembershipId: number;
let otherAccessId: number;
let otherSourceId: number;
let otherRecipeId: number;
let otherCookingId: number;
let ownSourceId: number;
let ownRecipeId: number;
let ownCookingId: number;

const memberOperation = () => ({ user: alex, overrideAccess: false }) as const;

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

  trial = await provisionTrialHousehold(payload, {
    origin: "http://localhost:3000",
    accessKeys: {
      alex: "security-access-alex",
      sam: "security-access-sam",
    },
  });

  const login = await payload.login({
    collection: "product-accesses",
    data: {
      username: "trial-member-alex-access",
      password: "security-access-alex",
    },
  });

  if (!login.user) {
    throw new Error("Expected Alex's trial access to authenticate.");
  }
  alex = login.user;

  const otherHousehold = await payload.create({
    collection: "households",
    data: { provisioningKey: `security-household-${randomUUID()}` },
  });
  otherHouseholdId = otherHousehold.id;
  const otherMembership = await payload.create({
    collection: "household-memberships",
    data: {
      provisioningKey: `security-membership-${randomUUID()}`,
      displayName: "Morgan",
      household: otherHouseholdId,
    },
  });
  otherMembershipId = otherMembership.id;
  const otherAccess = await payload.create({
    collection: "product-accesses",
    data: {
      provisioningKey: `security-access-${randomUUID()}`,
      accessKey: `security-key-${randomUUID()}`,
      username: `security-user-${randomUUID()}`,
      password: `security-password-${randomUUID()}`,
      membership: otherMembershipId,
    },
  });
  otherAccessId = otherAccess.id;
  const otherSource = await payload.create({
    collection: "sources",
    data: {
      household: otherHouseholdId,
      identityKey: "set-by-hook",
      normalizedUrl: "set-by-hook",
      url: "https://other.example/security-source",
    },
  });
  otherSourceId = otherSource.id;
  const otherRecipe = await payload.create({
    collection: "recipes",
    data: {
      addedBy: otherMembershipId,
      household: otherHouseholdId,
      inTryQueue: false,
      judgment: "neutral",
      source: otherSourceId,
      title: "Other Household Recipe",
      titleLookupStatus: "succeeded",
    },
  });
  otherRecipeId = otherRecipe.id;
  const otherCooking = await payload.create({
    collection: "cookings",
    data: {
      cookedOn: "2026-08-13T00:00:00.000Z",
      household: otherHouseholdId,
      recipe: otherRecipeId,
    },
  });
  otherCookingId = otherCooking.id;

  const ownSource = await payload.create({
    collection: "sources",
    data: {
      household: Number(trial.householdId),
      identityKey: "set-by-hook",
      normalizedUrl: "set-by-hook",
      url: "https://trial.example/security-source",
    },
  });
  ownSourceId = ownSource.id;
  const ownRecipe = await payload.create({
    collection: "recipes",
    data: {
      addedBy: Number(trial.memberships[0].id),
      household: Number(trial.householdId),
      inTryQueue: false,
      judgment: "neutral",
      source: ownSourceId,
      title: "Trial Household Recipe",
      titleLookupStatus: "succeeded",
    },
  });
  ownRecipeId = ownRecipe.id;
  const ownCooking = await payload.create({
    collection: "cookings",
    data: {
      cookedOn: "2026-08-13T00:00:00.000Z",
      household: Number(trial.householdId),
      recipe: ownRecipeId,
    },
  });
  ownCookingId = ownCooking.id;
});

afterAll(async () => {
  await payload?.destroy();
  await Promise.all(
    [databasePath, `${databasePath}-shm`, `${databasePath}-wal`].map((path) =>
      unlink(path).catch(() => undefined),
    ),
  );
});

describe("Household security", () => {
  it("scopes every POC record list to the authenticated membership", async () => {
    const operation = memberOperation();
    const [households, memberships, accesses, sources, recipes, cookings] =
      await Promise.all([
        payload.find({
          collection: "households",
          pagination: false,
          ...operation,
        }),
        payload.find({
          collection: "household-memberships",
          pagination: false,
          ...operation,
        }),
        payload.find({
          collection: "product-accesses",
          pagination: false,
          ...operation,
        }),
        payload.find({
          collection: "sources",
          pagination: false,
          ...operation,
        }),
        payload.find({
          collection: "recipes",
          pagination: false,
          ...operation,
        }),
        payload.find({
          collection: "cookings",
          pagination: false,
          ...operation,
        }),
      ]);

    expect(households.docs.map(({ id }) => id)).toEqual([trial.householdId]);
    expect(new Set(memberships.docs.map(({ id }) => id))).toEqual(
      new Set(trial.memberships.map(({ id }) => id)),
    );
    expect(accesses.docs.map(({ id }) => id)).toEqual([alex.id]);
    expect(sources.docs.map(({ id }) => id)).toEqual([ownSourceId]);
    expect(recipes.docs.map(({ id }) => id)).toEqual([ownRecipeId]);
    expect(cookings.docs.map(({ id }) => id)).toEqual([ownCookingId]);
  });

  it("rejects reads of every POC record owned by another Household", async () => {
    const operation = memberOperation();
    const reads = [
      () =>
        payload.findByID({
          collection: "households",
          id: otherHouseholdId,
          ...operation,
        }),
      () =>
        payload.findByID({
          collection: "household-memberships",
          id: otherMembershipId,
          ...operation,
        }),
      () =>
        payload.findByID({
          collection: "product-accesses",
          id: otherAccessId,
          ...operation,
        }),
      () =>
        payload.findByID({
          collection: "sources",
          id: otherSourceId,
          ...operation,
        }),
      () =>
        payload.findByID({
          collection: "recipes",
          id: otherRecipeId,
          ...operation,
        }),
      () =>
        payload.findByID({
          collection: "cookings",
          id: otherCookingId,
          ...operation,
        }),
    ];

    for (const read of reads) {
      await expect(read()).rejects.toThrow();
    }
  });

  it("rejects updates and deletes of every POC record owned by another Household", async () => {
    const operation = memberOperation();
    const updates = [
      () =>
        payload.update({
          collection: "households",
          id: otherHouseholdId,
          data: {},
          ...operation,
        }),
      () =>
        payload.update({
          collection: "household-memberships",
          id: otherMembershipId,
          data: { displayName: "Leaked membership" },
          ...operation,
        }),
      () =>
        payload.update({
          collection: "product-accesses",
          id: otherAccessId,
          data: { accessKey: "leaked-access" },
          ...operation,
        }),
      () =>
        payload.update({
          collection: "sources",
          id: otherSourceId,
          data: {},
          ...operation,
        }),
      () =>
        payload.update({
          collection: "recipes",
          id: otherRecipeId,
          data: { title: "Leaked Recipe" },
          ...operation,
        }),
      () =>
        payload.update({
          collection: "cookings",
          id: otherCookingId,
          data: {},
          ...operation,
        }),
    ];
    const deletions = [
      () =>
        payload.delete({
          collection: "households",
          id: otherHouseholdId,
          ...operation,
        }),
      () =>
        payload.delete({
          collection: "household-memberships",
          id: otherMembershipId,
          ...operation,
        }),
      () =>
        payload.delete({
          collection: "product-accesses",
          id: otherAccessId,
          ...operation,
        }),
      () =>
        payload.delete({
          collection: "sources",
          id: otherSourceId,
          ...operation,
        }),
      () =>
        payload.delete({
          collection: "recipes",
          id: otherRecipeId,
          ...operation,
        }),
      () =>
        payload.delete({
          collection: "cookings",
          id: otherCookingId,
          ...operation,
        }),
    ];

    for (const mutation of [...updates, ...deletions]) {
      await expect(mutation()).rejects.toThrow();
    }
  });

  it("rejects member-created records and cross-Household relationships", async () => {
    const operation = memberOperation();

    await expect(
      payload.create({
        collection: "households",
        data: { provisioningKey: `member-household-${randomUUID()}` },
        ...operation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.create({
        collection: "household-memberships",
        data: {
          provisioningKey: `cross-membership-${randomUUID()}`,
          displayName: "Cross Household member",
          household: otherHouseholdId,
        },
        ...operation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.create({
        collection: "product-accesses",
        data: {
          provisioningKey: `cross-access-${randomUUID()}`,
          accessKey: `cross-key-${randomUUID()}`,
          username: `cross-user-${randomUUID()}`,
          password: `cross-password-${randomUUID()}`,
          membership: otherMembershipId,
        },
        ...operation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.create({
        collection: "sources",
        data: {
          household: otherHouseholdId,
          identityKey: "set-by-hook",
          normalizedUrl: "set-by-hook",
          url: "https://cross.example/security-source",
        },
        ...operation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.create({
        collection: "recipes",
        data: {
          addedBy: Number(trial.memberships[0].id),
          household: Number(trial.householdId),
          inTryQueue: true,
          judgment: "neutral",
          source: otherSourceId,
          title: "Cross Household Recipe",
          titleLookupStatus: "succeeded",
        },
        ...operation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.create({
        collection: "cookings",
        data: {
          cookedOn: "2026-08-13T00:00:00.000Z",
          household: Number(trial.householdId),
          recipe: otherRecipeId,
        },
        ...operation,
      }),
    ).rejects.toThrow();
  });
});
