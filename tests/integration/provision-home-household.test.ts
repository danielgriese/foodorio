import { createLocalReq, loginOperation, type Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  deriveMemberAccessKey,
  parseHouseholdMembers,
} from "../../src/provisioning/member-access-key";
import {
  HOME_HOUSEHOLD_KEY,
  provisionHomeHousehold,
} from "../../src/provisioning/provision-home-household";

await createPostgresTestDatabase("foodorio_home_provisioning_test");
process.env.PAYLOAD_SECRET = "home-household-integration-test-secret";

const origin = "http://localhost:3000";
const firstSecret = "a".repeat(64);
const secondSecret = "b".repeat(64);

let payload: Payload;

function provision(members: string, accessSecret = firstSecret) {
  return provisionHomeHousehold(payload, { members, accessSecret, origin });
}

function accessUsername(membershipKey: string) {
  return `${membershipKey}:access`;
}

/** Logs in like `/enter/[accessKey]`, which keeps the session token. */
async function login(membershipKey: string, accessKey: string) {
  return loginOperation({
    collection: payload.collections["product-accesses"],
    data: { username: accessUsername(membershipKey), password: accessKey },
    overrideAccess: true,
    req: await createLocalReq({}, payload),
  });
}

async function sessionUser(token: string) {
  const { user } = await payload.auth({
    headers: new Headers({ Authorization: `JWT ${token}` }),
  });
  return user;
}

async function homeMemberships() {
  const household = await payload.find({
    collection: "households",
    where: { provisioningKey: { equals: HOME_HOUSEHOLD_KEY } },
    depth: 0,
  });
  const memberships = await payload.find({
    collection: "household-memberships",
    where: { household: { equals: household.docs[0]?.id } },
    depth: 0,
    pagination: false,
    sort: "createdAt",
  });
  return memberships.docs;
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
});

describe("member access keys", () => {
  it("parses member names and rejects empty, duplicate, and too many names", () => {
    expect(parseHouseholdMembers(" Daniel , Anna ")).toEqual(["Daniel", "Anna"]);
    expect(() => parseHouseholdMembers("")).toThrow();
    expect(() => parseHouseholdMembers("Daniel,,Anna")).toThrow();
    expect(() => parseHouseholdMembers("Daniel,daniel")).toThrow();
    expect(() => parseHouseholdMembers("A,B,C,D,E,F,G")).toThrow();
    expect(deriveMemberAccessKey(firstSecret, "Daniel")).toBe(
      deriveMemberAccessKey(firstSecret, "daniel"),
    );
    expect(deriveMemberAccessKey(firstSecret, "Daniel")).not.toBe(
      deriveMemberAccessKey(secondSecret, "Daniel"),
    );
  });
});

describe("provisionHomeHousehold", () => {
  it("creates one Household with one member and access per name, idempotently", async () => {
    const first = await provision("Daniel,Anna");
    const second = await provision("Daniel,Anna");

    expect(first.members.map(({ access }) => access)).toEqual(["created", "created"]);
    expect(second.members.map(({ access }) => access)).toEqual(["unchanged", "unchanged"]);
    expect(second.householdId).toBe(first.householdId);
    expect(second.members.map(({ accessUrl }) => accessUrl)).toEqual(
      first.members.map(({ accessUrl }) => accessUrl),
    );
    expect(first.members[0].accessUrl).toBe(
      `${origin}/enter/${deriveMemberAccessKey(firstSecret, "Daniel")}`,
    );

    const households = await payload.find({ collection: "households", depth: 0 });
    expect(households.docs.map(({ provisioningKey }) => provisioningKey)).toEqual([
      HOME_HOUSEHOLD_KEY,
    ]);
    expect((await homeMemberships()).map(({ displayName }) => displayName)).toEqual([
      "Daniel",
      "Anna",
    ]);

    const { user } = await login(
      `${HOME_HOUSEHOLD_KEY}:member:daniel`,
      deriveMemberAccessKey(firstSecret, "Daniel"),
    );
    expect(user).toBeTruthy();
  });

  it("adds a member for a new name and keeps existing members", async () => {
    const before = await provision("Daniel,Anna");
    const after = await provision("Daniel,Anna,Kim");

    expect(after.members.map(({ access }) => access)).toEqual([
      "unchanged",
      "unchanged",
      "created",
    ]);
    expect(after.members.slice(0, 2).map(({ membershipId }) => membershipId)).toEqual(
      before.members.map(({ membershipId }) => membershipId),
    );
    expect(await homeMemberships()).toHaveLength(3);
  });

  it("rotates every access key and ends old sessions when the secret changes", async () => {
    await provision("Daniel,Anna,Kim");
    const membershipKey = `${HOME_HOUSEHOLD_KEY}:member:daniel`;
    const oldKey = deriveMemberAccessKey(firstSecret, "Daniel");
    const { token } = await login(membershipKey, oldKey);
    expect(token).toBeTruthy();
    expect(await sessionUser(token!)).toBeTruthy();

    const rotated = await provision("Daniel,Anna,Kim", secondSecret);

    expect(rotated.members.map(({ access }) => access)).toEqual([
      "rotated",
      "rotated",
      "rotated",
    ]);
    await expect(login(membershipKey, oldKey)).rejects.toThrow();
    expect(await sessionUser(token!)).toBeNull();
    const { user } = await login(
      membershipKey,
      deriveMemberAccessKey(secondSecret, "Daniel"),
    );
    expect(user).toBeTruthy();
  });

  it("ends a removed member's membership, keeps their Recipes, and lets them rejoin", async () => {
    const provisioned = await provision("Daniel,Anna,Kim", secondSecret);
    const kim = provisioned.members.find(({ displayName }) => displayName === "Kim")!;
    const source = await payload.create({
      collection: "sources",
      data: {
        household: Number(provisioned.householdId),
        identityKey: "set-by-hook",
        normalizedUrl: "set-by-hook",
        url: "https://example.test/kims-recipe",
      },
    });
    const recipe = await payload.create({
      collection: "recipes",
      data: {
        addedBy: Number(kim.membershipId),
        household: Number(provisioned.householdId),
        inTryQueue: true,
        judgment: "neutral",
        source: source.id,
        title: "Kim's Recipe",
        titleLookupStatus: "succeeded",
      },
    });
    const kimKey = deriveMemberAccessKey(secondSecret, "Kim");
    const kimMembershipKey = `${HOME_HOUSEHOLD_KEY}:member:kim`;

    const removed = await provision("Daniel,Anna", secondSecret);

    expect(removed.endedMembers).toEqual([
      { displayName: "Kim", membershipId: kim.membershipId },
    ]);
    const kimMembership = await payload.findByID({
      collection: "household-memberships",
      id: kim.membershipId,
    });
    expect(kimMembership.endedAt).toBeTruthy();
    await expect(login(kimMembershipKey, kimKey)).rejects.toThrow();
    expect(
      (await payload.findByID({ collection: "recipes", id: recipe.id, depth: 0 }))
        .household,
    ).toBe(provisioned.householdId);

    const rejoined = await provision("Daniel,Anna,Kim", secondSecret);
    const newKim = rejoined.members.find(({ displayName }) => displayName === "Kim")!;
    expect(newKim.access).toBe("created");
    expect(newKim.membershipId).not.toBe(kim.membershipId);
    const { user } = await login(`${kimMembershipKey}:2`, kimKey);
    expect(user).toBeTruthy();
  });
});
