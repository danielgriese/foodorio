import { randomUUID } from "node:crypto";

import pg from "pg";
import type { Payload, PayloadRequest, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  completeDraftExtraction,
  configureCaptureExtraction,
  confirmCapture,
} from "../../src/capture/capture-drafts";
import {
  handleShareCapture,
  SHARE_MESSAGES,
  shareMethodNotAllowed,
} from "../../src/capture/share-endpoint";
import { resetShareRateLimit, SHARE_RATE_LIMIT } from "../../src/capture/share-rate-limit";
import {
  createShareToken,
  hashShareToken,
  removeShareToken,
  SHARE_TOKEN_PREFIX,
  shareTokenStatus,
} from "../../src/capture/share-tokens";
import { removeHouseholdMember } from "../../src/household/household-members";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";

const database = await createPostgresTestDatabase("foodorio_share_tokens_test");
process.env.PAYLOAD_SECRET = "share-tokens-integration-test-secret";

const ENDPOINT = "http://localhost:3000/api/captures/share";
const INSTAGRAM_SHARE =
  "Look at this reel by @cook.with.kim https://www.instagram.com/reel/C9xYz12AbCd/?igsh=MWQ1ZGUxMzBkMg== so good!";

let payload: Payload;
let alex: TypedUser;
let sam: TypedUser;
let trialHouseholdId: number;
let alexMembershipId: number;
let samMembershipId: number;
let morgan: TypedUser;
let otherHouseholdId: number;

async function login(username: string, password: string): Promise<TypedUser> {
  const result = await payload.login({
    collection: "product-accesses",
    data: { username, password },
  });
  if (!result.user) {
    throw new Error(`Expected ${username} to sign in.`);
  }
  return result.user;
}

const asMember = (user: TypedUser): Promise<PayloadRequest> =>
  createLocalReq({ user }, payload);

function membershipOf(user: TypedUser): number {
  const membership = (user as unknown as { membership: number | { id: number } }).membership;
  return typeof membership === "object" ? membership.id : membership;
}

type ShareCall = {
  token?: string;
  json?: Record<string, unknown>;
  form?: Record<string, string>;
  text?: string;
  headers?: Record<string, string>;
};

async function share({ token, json, form, text, headers = {} }: ShareCall) {
  const requestHeaders: Record<string, string> = { ...headers };
  let body: string | undefined;

  if (token) {
    requestHeaders.authorization = `Bearer ${token}`;
  }
  if (json) {
    requestHeaders["content-type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form) {
    requestHeaders["content-type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(form).toString();
  } else if (text !== undefined) {
    requestHeaders["content-type"] = "text/plain; charset=utf-8";
    body = text;
  }

  const response = await handleShareCapture(
    new Request(ENDPOINT, { method: "POST", headers: requestHeaders, body }),
    payload,
  );
  return { status: response.status, body: await response.json(), headers: response.headers };
}

async function draftsFor(normalizedUrl: string) {
  return (
    await payload.find({
      collection: "capture-drafts",
      where: { normalizedUrl: { equals: normalizedUrl } },
      depth: 0,
      pagination: false,
    })
  ).docs;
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
  const trial = await provisionTrialHousehold(payload, {
    origin: "http://localhost:3000",
    accessKeys: { alex: "trial-access-alex", sam: "trial-access-sam" },
  });
  trialHouseholdId = Number(trial.householdId);
  alex = await login("trial-member-alex-access", "trial-access-alex");
  sam = await login("trial-member-sam-access", "trial-access-sam");
  alexMembershipId = membershipOf(alex);
  samMembershipId = membershipOf(sam);

  // The share answers come in the member's language (default: German). Both
  // members read English here, so the tests can assert the English texts.
  for (const id of [alexMembershipId, samMembershipId]) {
    await payload.update({
      collection: "household-memberships",
      id,
      data: { language: "en" },
      overrideAccess: true,
    });
  }

  // Household B with one member, Morgan.
  const other = await payload.create({
    collection: "households",
    data: { provisioningKey: `other-household-${randomUUID()}` },
  });
  otherHouseholdId = other.id;
  const morganMembership = await payload.create({
    collection: "household-memberships",
    data: {
      provisioningKey: `other-member-${randomUUID()}`,
      displayName: "Morgan",
      household: otherHouseholdId,
    },
  });
  await payload.create({
    collection: "product-accesses",
    data: {
      provisioningKey: "morgan-access",
      username: "morgan-access",
      accessKey: "morgan-access-key",
      password: "morgan-access-key",
      membership: morganMembership.id,
    },
  });
  morgan = await login("morgan-access", "morgan-access-key");

  configureCaptureExtraction(async () => undefined);
});

beforeEach(() => resetShareRateLimit());

afterAll(async () => {
  await payload?.destroy();
});

describe("Share tokens", () => {
  it("creates a token, shows it once, and stores only its hash", async () => {
    const created = await createShareToken(await asMember(alex));

    expect(created.token.startsWith(SHARE_TOKEN_PREFIX)).toBe(true);
    expect(created.token.length).toBeGreaterThanOrEqual(SHARE_TOKEN_PREFIX.length + 43);
    expect(created.lastUsedAt).toBeNull();

    const client = new pg.Client({ connectionString: database.url });
    await client.connect();
    const { rows } = await client.query("SELECT * FROM share_tokens WHERE membership_id = $1", [
      alexMembershipId,
    ]);
    await client.end();

    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).toBe(hashShareToken(created.token));
    expect(JSON.stringify(rows)).not.toContain(created.token);
    expect(JSON.stringify(rows)).not.toContain(created.token.slice(SHARE_TOKEN_PREFIX.length));

    await expect(shareTokenStatus(await asMember(alex))).resolves.toEqual({
      createdAt: created.createdAt,
      lastUsedAt: null,
    });
    // Sam's status is Sam's own: Alex's token is not visible to Sam.
    await expect(shareTokenStatus(await asMember(sam))).resolves.toBeNull();
  });

  it("replaces the old token: the old one stops working at once", async () => {
    const first = await createShareToken(await asMember(alex));
    const second = await createShareToken(await asMember(alex));

    expect(second.token).not.toBe(first.token);
    expect(
      (
        await payload.count({
          collection: "share-tokens",
          where: { membership: { equals: alexMembershipId } },
        })
      ).totalDocs,
    ).toBe(1);

    const old = await share({ token: first.token, json: { text: "https://example.com/replaced" } });
    expect(old.status).toBe(401);
    const current = await share({ token: second.token, json: { text: "https://example.com/replaced" } });
    expect(current.status).toBe(200);
  });

  it("removes a token: a revoked token answers 401 with the same message as a wrong one", async () => {
    const { token } = await createShareToken(await asMember(alex));
    await expect(removeShareToken(await asMember(alex))).resolves.toBe(true);
    await expect(shareTokenStatus(await asMember(alex))).resolves.toBeNull();

    const revoked = await share({ token, json: { text: INSTAGRAM_SHARE } });
    const wrong = await share({
      token: `${SHARE_TOKEN_PREFIX}${"A".repeat(43)}`,
      json: { text: INSTAGRAM_SHARE },
    });
    const missing = await share({ json: { text: INSTAGRAM_SHARE } });

    for (const result of [revoked, wrong, missing]) {
      expect(result.status).toBe(401);
      expect(result.body).toEqual({ ok: false, message: SHARE_MESSAGES.unauthorized });
    }
    expect(revoked.headers.get("www-authenticate")).toMatch(/^Bearer/);
  });
});

describe("POST /api/captures/share", () => {
  it("starts a Capture for the member's Household from an Instagram share sentence", async () => {
    const { token } = await createShareToken(await asMember(alex));
    const result = await share({ token, json: { text: INSTAGRAM_SHARE } });

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      ok: true,
      status: "started",
      message: SHARE_MESSAGES.started,
    });
    expect(result.headers.get("access-control-allow-origin")).toBeNull();
    expect(result.headers.get("cache-control")).toBe("no-store");

    const [draft] = await draftsFor("https://www.instagram.com/reel/C9xYz12AbCd");
    expect(draft).toMatchObject({
      household: trialHouseholdId,
      createdBy: alexMembershipId,
      status: "processing",
    });

    const status = await shareTokenStatus(await asMember(alex));
    expect(status?.lastUsedAt).toEqual(expect.any(String));
  });

  it("answers in the member's language, whatever the request header says", async () => {
    await payload.update({
      collection: "household-memberships",
      id: samMembershipId,
      data: { language: "de" },
      overrideAccess: true,
    });
    try {
      const { token } = await createShareToken(await asMember(sam));
      const result = await share({
        token,
        json: { url: "https://example.com/recipes/apfelkuchen" },
        headers: { "accept-language": "en-US" },
      });

      expect(result.body).toMatchObject({
        ok: true,
        status: "started",
        message: "In Foodorio gespeichert: Rezept wird erfasst…",
      });
    } finally {
      await payload.update({
        collection: "household-memberships",
        id: samMembershipId,
        data: { language: "en" },
        overrideAccess: true,
      });
    }
  });

  it("answers already-in-progress for an open draft and already-saved for a Recipe", async () => {
    const { token } = await createShareToken(await asMember(sam));
    const link = "https://example.com/recipes/lemon-cake";

    const first = await share({ token, json: { url: link } });
    expect(first.body.status).toBe("started");

    const again = await share({ token, json: { text: `Try this ${link} !` } });
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ ok: true, status: "already-in-progress" });

    const [draft] = await draftsFor(link);
    const content = {
      title: "Lemon cake",
      ingredients: [{ original: "200g flour" }],
      steps: [{ text: "Bake." }],
    };
    await completeDraftExtraction(await createLocalReq({}, payload), draft.id, draft.attempt, {
      ok: true,
      content,
      imageId: null,
      method: "json-ld",
      warnings: [],
    });
    await confirmCapture(await asMember(sam), draft.id, content, { addToTryQueue: true });

    const saved = await share({ token, json: { text: link } });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({
      ok: true,
      status: "already-saved",
      title: "Lemon cake",
      message: "Already in Foodorio: Lemon cake",
    });
  });

  it("accepts a form body, a plain-text body, and the token in the body", async () => {
    const { token } = await createShareToken(await asMember(alex));

    const form = await share({ token, form: { text: "See https://example.com/form-body" } });
    expect(form.body).toMatchObject({ ok: true, status: "started" });

    const plain = await share({ token, text: "See https://example.com/plain-body" });
    expect(plain.body).toMatchObject({ ok: true, status: "started" });

    const jsonToken = await share({ json: { text: "https://example.com/json-token", token } });
    expect(jsonToken.body).toMatchObject({ ok: true, status: "started" });

    const formToken = await share({ form: { text: "https://example.com/form-token", token } });
    expect(formToken.body).toMatchObject({ ok: true, status: "started" });

    expect(await draftsFor("https://example.com/form-token")).toHaveLength(1);
  });

  it("finds the link when a Shortcut names the field differently or nests it", async () => {
    const { token } = await createShareToken(await asMember(alex));

    const otherKey = await share({ token, json: { Text: "https://example.com/other-key" } });
    expect(otherKey.body).toMatchObject({ ok: true, status: "started" });

    const list = await share({ token, json: { text: ["https://example.com/in-a-list"] } });
    expect(list.body).toMatchObject({ ok: true, status: "started" });

    const nested = await share({
      token,
      json: { text: { link: "https://example.com/in-a-dictionary" } },
    });
    expect(nested.body).toMatchObject({ ok: true, status: "started" });
  });

  it("answers 422 with a friendly message when the shared text has no link", async () => {
    const { token } = await createShareToken(await asMember(alex));
    const result = await share({ token, json: { text: "just a caption, no link here" } });

    expect(result.status).toBe(422);
    expect(result.body).toEqual({ ok: false, message: SHARE_MESSAGES.noLink });
  });

  it("answers 400 for a JSON body that cannot be read", async () => {
    const { token } = await createShareToken(await asMember(alex));
    const response = await handleShareCapture(
      new Request(ENDPOINT, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: "{not json",
      }),
      payload,
    );
    expect(response.status).toBe(400);
  });

  it(`rate-limits a token after ${SHARE_RATE_LIMIT} requests in a minute`, async () => {
    const { token } = await createShareToken(await asMember(alex));
    const statuses: number[] = [];

    for (let index = 0; index <= SHARE_RATE_LIMIT; index += 1) {
      statuses.push((await share({ token, json: { text: "no link" } })).status);
    }

    expect(statuses.slice(0, SHARE_RATE_LIMIT).every((status) => status === 422)).toBe(true);
    const limited = await share({ token, json: { text: "https://example.com/limited" } });
    expect(statuses.at(-1)).toBe(429);
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ ok: false, message: SHARE_MESSAGES.rateLimited });
    expect(limited.headers.get("retry-after")).toBe("60");
    expect(await draftsFor("https://example.com/limited")).toHaveLength(0);

    // Another member's token has its own limit.
    const { token: samToken } = await createShareToken(await asMember(sam));
    expect((await share({ token: samToken, json: { text: "no link" } })).status).toBe(422);
  });

  it("never lets a token of Household B start a Capture in Household A", async () => {
    const { token: morganToken } = await createShareToken(await asMember(morgan));
    const link = "https://example.com/recipes/lemon-cake"; // A Recipe in the trial Household.

    const result = await share({ token: morganToken, json: { text: link } });

    // B does not learn about A's Recipe: B starts its own Capture.
    expect(result.body).toMatchObject({ ok: true, status: "started" });
    expect(result.body.title).not.toBe("Lemon cake");
    const drafts = await draftsFor(link);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ household: otherHouseholdId });

    // A body field cannot name another Household or member.
    const sneaky = await share({
      token: morganToken,
      json: {
        text: "https://example.com/sneaky",
        household: trialHouseholdId,
        membership: alexMembershipId,
      },
    });
    expect(sneaky.body.status).toBe("started");
    const [sneakyDraft] = await draftsFor("https://example.com/sneaky");
    expect(sneakyDraft).toMatchObject({ household: otherHouseholdId });
  });

  it("stops a token when its member leaves the Household", async () => {
    const { token } = await createShareToken(await asMember(sam));
    await removeHouseholdMember(await asMember(alex), samMembershipId);

    const result = await share({ token, json: { text: "https://example.com/after-leaving" } });
    expect(result.status).toBe(401);
    expect(
      (
        await payload.count({
          collection: "share-tokens",
          where: { membership: { equals: samMembershipId } },
        })
      ).totalDocs,
    ).toBe(0);
  });

  it("refuses a request from another site's web page", async () => {
    const { token } = await createShareToken(await asMember(alex));
    const result = await share({
      token,
      json: { text: "https://example.com/cross-site" },
      headers: { origin: "https://evil.example" },
    });

    expect(result.status).toBe(403);
    expect(await draftsFor("https://example.com/cross-site")).toHaveLength(0);
  });

  it("answers 405 to a GET", async () => {
    const response = shareMethodNotAllowed();

    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("POST");
    expect(await response.json()).toMatchObject({ ok: false });
  });
});
