import { createLocalReq, loginOperation, type Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  deriveMemberAccessKey,
  parseHouseholdMembers,
} from "../../src/provisioning/member-access-key";
import {
  addHouseholdMember,
  regenerateMemberAccessLink,
  removeHouseholdMember,
} from "../../src/household/household-members";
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

/** Opens an access link like `/enter/[accessKey]`; null when it is rejected. */
async function enter(accessKey: string) {
  const access = (
    await payload.find({
      collection: "product-accesses",
      where: { accessKey: { equals: accessKey } },
      depth: 0,
      limit: 1,
    })
  ).docs[0];
  if (!access) {
    return null;
  }

  const { token } = await loginOperation({
    collection: payload.collections["product-accesses"],
    data: { username: access.username, password: accessKey },
    overrideAccess: true,
    req: await createLocalReq({}, payload),
  });
  return token ?? null;
}

/** A factory of fresh requests made by a signed-in member. */
async function memberRequest(membershipKey: string, accessKey: string) {
  const { token } = await login(membershipKey, accessKey);
  const user = await sessionUser(token!);
  return () => createLocalReq({ user: user! }, payload);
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

  it("never ends a membership when a name leaves the list", async () => {
    const before = await homeMemberships();
    const provisioned = await provision("Daniel", secondSecret);

    expect(provisioned.members.map(({ access }) => access)).toEqual(["unchanged"]);
    expect(await homeMemberships()).toEqual(before);
    const { user } = await login(
      `${HOME_HOUSEHOLD_KEY}:member:kim`,
      deriveMemberAccessKey(secondSecret, "Kim"),
    );
    expect(user).toBeTruthy();
  });

  it("leaves members that are managed in the app alone", async () => {
    const daniel = await memberRequest(
      `${HOME_HOUSEHOLD_KEY}:member:daniel`,
      deriveMemberAccessKey(secondSecret, "Daniel"),
    );
    const anna = (await homeMemberships()).find(
      ({ displayName }) => displayName === "Anna",
    )!;
    const kim = (await homeMemberships()).find(
      ({ displayName }) => displayName === "Kim",
    )!;

    // In the app: Lou joins, Anna gets a new link, Kim is removed.
    const lou = await addHouseholdMember(await daniel(), "Lou");
    const annaLink = await regenerateMemberAccessLink(await daniel(), anna.id);
    await removeHouseholdMember(await daniel(), kim.id);

    // The next build still lists Kim and rotates the secret.
    const provisioned = await provision("Daniel,Anna,Kim", firstSecret);

    expect(
      Object.fromEntries(
        provisioned.members.map(({ displayName, access }) => [displayName, access]),
      ),
    ).toEqual({ Daniel: "rotated", Anna: "app-managed", Kim: "removed" });
    expect(provisioned.members.find(({ displayName }) => displayName === "Anna"))
      .not.toHaveProperty("accessUrl");

    const active = (await homeMemberships())
      .filter(({ endedAt }) => !endedAt)
      .map(({ displayName }) => displayName);
    expect(active).toEqual(["Daniel", "Anna", "Lou"]);

    // App links survive the rotation; derived links of Anna and Kim stay dead.
    expect(await enter(annaLink.accessKey)).toBeTruthy();
    expect(await enter(lou.accessKey)).toBeTruthy();
    expect(await enter(deriveMemberAccessKey(firstSecret, "Daniel"))).toBeTruthy();
    expect(await enter(deriveMemberAccessKey(secondSecret, "Daniel"))).toBeNull();
    expect(await enter(deriveMemberAccessKey(firstSecret, "Anna"))).toBeNull();
    expect(await enter(deriveMemberAccessKey(firstSecret, "Kim"))).toBeNull();

    // A listed name that a member added in the app already has is not doubled.
    const again = await provision("Daniel,Anna,Kim,Lou", firstSecret);
    expect(again.members.map(({ access }) => access)).toEqual([
      "unchanged",
      "app-managed",
      "removed",
      "app-managed",
    ]);
    expect(await homeMemberships()).toHaveLength(4);
  });
});
