import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";

import type { Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";

const databasePath = `./foodorio-test-${randomUUID()}.db`;
process.env.DATABASE_URL = `file:${databasePath}`;
process.env.PAYLOAD_SECRET = "ticket-22-integration-test-secret";

let payload: Payload;
const trialAccessKeys = {
  alex: "trial-access-alex",
  sam: "trial-access-sam",
};

function provisionTrial() {
  return provisionTrialHousehold(payload, {
    origin: "http://localhost:3000",
    accessKeys: trialAccessKeys,
  });
}

async function authenticateAlex() {
  const { user } = await payload.login({
    collection: "product-accesses",
    data: {
      username: "trial-member-alex-access",
      password: trialAccessKeys.alex,
    },
  });

  if (!user) {
    throw new Error("Expected Alex's trial access to authenticate.");
  }

  return user;
}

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
});

afterAll(async () => {
  await payload?.destroy();
  await Promise.all(
    [databasePath, `${databasePath}-shm`, `${databasePath}-wal`].map((path) =>
      unlink(path).catch(() => undefined),
    ),
  );
});

describe("provisionTrialHousehold", () => {
  it("keeps one durable Household, two memberships, and distinct member access", async () => {
    const first = await provisionTrial();
    const second = await provisionTrial();

    expect(second).toEqual(first);
    expect(new Set(first.memberships.map(({ id }) => id))).toHaveLength(2);
    expect(new Set(first.accessUrls)).toHaveLength(2);

    const [households, memberships, productAccesses] = await Promise.all([
      payload.find({ collection: "households", limit: 10 }),
      payload.find({ collection: "household-memberships", limit: 10 }),
      payload.find({ collection: "product-accesses", limit: 10 }),
    ]);

    expect(households.docs).toHaveLength(1);
    expect(memberships.docs).toHaveLength(2);
    expect(productAccesses.docs).toHaveLength(2);
    expect(
      new Set(
        memberships.docs.map(({ household }) =>
          typeof household === "object" ? household.id : household,
        ),
      ),
    ).toEqual(new Set([households.docs[0]?.id]));
  });

  it("scopes enforced Local API lists to the active membership Household", async () => {
    const provisioned = await provisionTrial();
    const otherHousehold = await payload.create({
      collection: "households",
      data: { provisioningKey: `other-household-${randomUUID()}` },
    });
    await payload.create({
      collection: "household-memberships",
      data: {
        provisioningKey: `other-member-${randomUUID()}`,
        displayName: "Taylor",
        household: otherHousehold.id,
      },
    });
    const user = await authenticateAlex();

    const [households, memberships] = await Promise.all([
      payload.find({
        collection: "households",
        user,
        overrideAccess: false,
        limit: 10,
      }),
      payload.find({
        collection: "household-memberships",
        user,
        overrideAccess: false,
        limit: 10,
      }),
    ]);

    expect(households.docs.map(({ id }) => id)).toEqual([
      provisioned.householdId,
    ]);
    expect(new Set(memberships.docs.map(({ id }) => id))).toEqual(
      new Set(provisioned.memberships.map(({ id }) => id)),
    );
  });

  it("rejects cross-Household reads, writes, deletes, and relationships", async () => {
    const provisioned = await provisionTrial();
    const otherHousehold = await payload.create({
      collection: "households",
      data: { provisioningKey: `isolated-household-${randomUUID()}` },
    });
    const otherMembership = await payload.create({
      collection: "household-memberships",
      data: {
        provisioningKey: `isolated-member-${randomUUID()}`,
        displayName: "Morgan",
        household: otherHousehold.id,
      },
    });
    const user = await authenticateAlex();

    const memberOperation = { user, overrideAccess: false } as const;

    await expect(
      payload.findByID({
        collection: "households",
        id: otherHousehold.id,
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.findByID({
        collection: "household-memberships",
        id: otherMembership.id,
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.update({
        collection: "households",
        id: otherHousehold.id,
        data: {},
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.update({
        collection: "household-memberships",
        id: otherMembership.id,
        data: { displayName: "Changed" },
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.delete({
        collection: "household-memberships",
        id: otherMembership.id,
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.delete({
        collection: "households",
        id: otherHousehold.id,
        ...memberOperation,
      }),
    ).rejects.toThrow();
    await expect(
      payload.create({
        collection: "household-memberships",
        data: {
          provisioningKey: `cross-related-${randomUUID()}`,
          displayName: "Cross related",
          household: otherHousehold.id,
        },
        ...memberOperation,
      }),
    ).rejects.toThrow();

    const alexMembershipId = provisioned.memberships[0].id;
    await expect(
      payload.update({
        collection: "household-memberships",
        id: alexMembershipId,
        data: { household: otherHousehold.id },
        ...memberOperation,
      }),
    ).rejects.toThrow();
    const alexMembership = await payload.findByID({
      collection: "household-memberships",
      id: alexMembershipId,
      depth: 0,
      ...memberOperation,
    });

    expect(alexMembership.household).toBe(provisioned.householdId);
  });

  it("prevents a product member from acquiring Payload operator capabilities", async () => {
    await provisionTrial();
    const user = await authenticateAlex();

    const memberOperation = { user, overrideAccess: false } as const;
    await expect(
      payload.find({ collection: "users", ...memberOperation }),
    ).rejects.toThrow();
    await expect(
      payload.create({
        collection: "users",
        data: {
          email: "member-created-operator@example.test",
          password: "member-created-operator-password",
        },
        ...memberOperation,
      }),
    ).rejects.toThrow();
  });

  it("revokes Household access when the authenticated membership ends", async () => {
    const provisioned = await provisionTrial();
    const user = await authenticateAlex();

    await payload.update({
      collection: "household-memberships",
      id: provisioned.memberships[0].id,
      data: { endedAt: new Date().toISOString() },
    });

    await expect(
      payload.findByID({
        collection: "households",
        id: provisioned.householdId,
        user,
        overrideAccess: false,
      }),
    ).rejects.toThrow();
  });
});
