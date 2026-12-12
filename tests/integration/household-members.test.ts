import { randomUUID } from "node:crypto";

import {
  createLocalReq,
  loginOperation,
  type Payload,
  type PayloadRequest,
} from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import { resolveActiveHouseholdMembership } from "../../src/access/household-access";
import {
  addHouseholdMember,
  regenerateMemberAccessLink,
  removeHouseholdMember,
} from "../../src/household/household-members";
import { deriveMemberAccessKey } from "../../src/provisioning/member-access-key";
import { provisionHomeHousehold } from "../../src/provisioning/provision-home-household";

await createPostgresTestDatabase("foodorio_members_test");
process.env.PAYLOAD_SECRET = "household-members-integration-test-secret";

const secret = "c".repeat(64);

let payload: Payload;
let homeHouseholdId: number;
let danielKey: string;
let otherHouseholdId: number;
let morganMembershipId: number;
let morganKey: string;

/** Opens an access link like `/enter/[accessKey]`; null when it is rejected. */
async function enter(accessKey: string): Promise<string | null> {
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

/** A request authenticated by a session token, as the GraphQL API builds it. */
async function sessionRequest(token: string): Promise<PayloadRequest | null> {
  const { user } = await payload.auth({
    headers: new Headers({ Authorization: `JWT ${token}` }),
  });
  return user ? createLocalReq({ user }, payload) : null;
}

async function requestWithKey(accessKey: string): Promise<PayloadRequest> {
  const token = await enter(accessKey);
  const req = token ? await sessionRequest(token) : null;
  if (!req) {
    throw new Error("Expected the access link to sign the member in.");
  }
  return req;
}

const asDaniel = () => requestWithKey(danielKey);
const asMorgan = () => requestWithKey(morganKey);

async function activeNames(householdId: number) {
  const memberships = await payload.find({
    collection: "household-memberships",
    where: {
      and: [{ household: { equals: householdId } }, { endedAt: { exists: false } }],
    },
    depth: 0,
    pagination: false,
    sort: "createdAt",
  });
  return memberships.docs.map(({ displayName }) => displayName);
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

  const home = await provisionHomeHousehold(payload, {
    members: "Daniel",
    accessSecret: secret,
    origin: "http://localhost:3000",
  });
  homeHouseholdId = Number(home.householdId);
  danielKey = deriveMemberAccessKey(secret, "Daniel");

  // A second Household with one member, Morgan.
  const other = await payload.create({
    collection: "households",
    data: { provisioningKey: `other-household-${randomUUID()}` },
  });
  otherHouseholdId = other.id;
  const morgan = await payload.create({
    collection: "household-memberships",
    data: {
      provisioningKey: `other-member-${randomUUID()}`,
      displayName: "Morgan",
      household: otherHouseholdId,
    },
  });
  morganMembershipId = morgan.id;
  morganKey = `morgan-key-${randomUUID()}`;
  await payload.create({
    collection: "product-accesses",
    data: {
      provisioningKey: `other-access-${randomUUID()}`,
      username: `other-access-${randomUUID()}`,
      accessKey: morganKey,
      password: morganKey,
      membership: morgan.id,
    },
  });
});

afterAll(async () => {
  await payload?.destroy();
});

describe("Household member management", () => {
  it("adds a member to the caller's Household with a working random access link", async () => {
    const kim = await addHouseholdMember(await asDaniel(), "  Kim  ");

    expect(kim.displayName).toBe("Kim");
    expect(Buffer.from(kim.accessKey, "base64url")).toHaveLength(32);
    expect(await activeNames(homeHouseholdId)).toEqual(["Daniel", "Kim"]);

    const kimRequest = await requestWithKey(kim.accessKey);
    expect(await resolveActiveHouseholdMembership(kimRequest)).toEqual({
      householdId: homeHouseholdId,
      membershipId: kim.membershipId,
    });
  });

  it("rejects an empty, too long, or duplicate name and a seventh member", async () => {
    await expect(addHouseholdMember(await asDaniel(), "   ")).rejects.toThrow(
      "Enter a name",
    );
    await expect(
      addHouseholdMember(await asDaniel(), "x".repeat(41)),
    ).rejects.toThrow("at most 40 characters");
    await expect(addHouseholdMember(await asDaniel(), "kIM")).rejects.toThrow(
      "Kim is already a Household member.",
    );
    expect((await addHouseholdMember(await asDaniel(), "x".repeat(40))).displayName)
      .toHaveLength(40);

    for (const name of ["Third", "Fourth", "Fifth"]) {
      await addHouseholdMember(await asDaniel(), name);
    }
    expect(await activeNames(homeHouseholdId)).toHaveLength(6);
    await expect(addHouseholdMember(await asDaniel(), "Seventh")).rejects.toThrow(
      "at most 6 members",
    );
    expect(await activeNames(homeHouseholdId)).toHaveLength(6);
  });

  it("regenerates a link: the old link and that member's sessions stop working", async () => {
    const lou = await addHouseholdMember(await asMorgan(), "Lou");
    const oldToken = (await enter(lou.accessKey))!;
    expect(await sessionRequest(oldToken)).toBeTruthy();

    const renewed = await regenerateMemberAccessLink(
      await asMorgan(),
      lou.membershipId,
    );

    expect(renewed.accessKey).not.toBe(lou.accessKey);
    expect(await enter(lou.accessKey)).toBeNull();
    expect(await sessionRequest(oldToken)).toBeNull();
    expect(await enter(renewed.accessKey)).toBeTruthy();

    // A member who renews their own link stays signed in on the device in use.
    const ownToken = (await enter(renewed.accessKey))!;
    const otherDeviceToken = (await enter(renewed.accessKey))!;
    const own = await regenerateMemberAccessLink(
      (await sessionRequest(ownToken))!,
      lou.membershipId,
    );
    expect(await enter(renewed.accessKey)).toBeNull();
    expect(await sessionRequest(otherDeviceToken)).toBeNull();
    expect(await sessionRequest(ownToken)).toBeTruthy();
    expect(await enter(own.accessKey)).toBeTruthy();

    await removeHouseholdMember(await asMorgan(), lou.membershipId);
  });

  it("removes another member: access ends at once and their Recipes stay", async () => {
    const kim = (
      await payload.find({
        collection: "household-memberships",
        where: { displayName: { equals: "Kim" } },
        depth: 0,
      })
    ).docs[0];
    const { accessKey } = await regenerateMemberAccessLink(await asDaniel(), kim.id);
    const kimToken = (await enter(accessKey))!;
    const source = await payload.create({
      collection: "sources",
      data: {
        household: homeHouseholdId,
        identityKey: "set-by-hook",
        normalizedUrl: "set-by-hook",
        url: "https://example.test/kims-recipe",
      },
    });
    const recipe = await payload.create({
      collection: "recipes",
      data: {
        addedBy: kim.id,
        household: homeHouseholdId,
        inTryQueue: true,
        judgment: "neutral",
        source: source.id,
        title: "Kim's Recipe",
        titleLookupStatus: "succeeded",
      },
    });

    expect(await removeHouseholdMember(await asDaniel(), kim.id)).toBe(true);

    expect(
      (await payload.findByID({ collection: "household-memberships", id: kim.id }))
        .endedAt,
    ).toBeTruthy();
    expect(await enter(accessKey)).toBeNull();
    expect(await sessionRequest(kimToken)).toBeNull();
    expect(await activeNames(homeHouseholdId)).not.toContain("Kim");
    expect(
      (await payload.findByID({ collection: "recipes", id: recipe.id, depth: 0 }))
        .household,
    ).toBe(homeHouseholdId);

    // The name is free again; rejoining creates a new membership.
    await expect(removeHouseholdMember(await asDaniel(), kim.id)).rejects.toThrow(
      "not found",
    );
    const rejoined = await addHouseholdMember(await asDaniel(), "Kim");
    expect(rejoined.membershipId).not.toBe(kim.id);
  });

  it("does not let a member remove themself or the last member", async () => {
    const daniel = await resolveActiveHouseholdMembership(await asDaniel());
    await expect(
      removeHouseholdMember(await asDaniel(), Number(daniel!.membershipId)),
    ).rejects.toThrow("You cannot remove yourself");

    expect(await activeNames(otherHouseholdId)).toEqual(["Morgan"]);
    await expect(
      removeHouseholdMember(await asMorgan(), morganMembershipId),
    ).rejects.toThrow("The last Household member cannot be removed.");
    expect(await activeNames(otherHouseholdId)).toEqual(["Morgan"]);
  });

  it("keeps a second Household from changing the first", async () => {
    const homeBefore = await activeNames(homeHouseholdId);
    const daniel = await resolveActiveHouseholdMembership(await asDaniel());
    const danielId = Number(daniel!.membershipId);

    await expect(
      regenerateMemberAccessLink(await asMorgan(), danielId),
    ).rejects.toThrow("not found");
    await expect(removeHouseholdMember(await asMorgan(), danielId)).rejects.toThrow(
      "not found",
    );
    expect(await enter(danielKey)).toBeTruthy();

    // The same name may exist in two Households; each add stays in its own.
    const otherDaniel = await addHouseholdMember(await asMorgan(), "Daniel");
    expect(await activeNames(otherHouseholdId)).toEqual(["Morgan", "Daniel"]);
    expect(await activeNames(homeHouseholdId)).toEqual(homeBefore);
    expect(
      (await resolveActiveHouseholdMembership(
        await requestWithKey(otherDaniel.accessKey),
      ))!.householdId,
    ).toBe(otherHouseholdId);

    // A signed-out caller and a Payload operator have no Household to change.
    await expect(
      addHouseholdMember(await createLocalReq({}, payload), "Nobody"),
    ).rejects.toThrow("An active Household membership is required.");
  });
});
