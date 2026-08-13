import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";

import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { getRecipe, saveSourceUrl } from "../../src/recipes/recipe-library";
import {
  createSourceProcessing,
  pageTitleSourceProcessingAdapter,
  type SourceProcessingAdapter,
} from "../../src/sources/source-processing";

const databasePath = `./foodorio-source-processing-test-${randomUUID()}.db`;
process.env.DATABASE_URL = `file:${databasePath}`;
process.env.PAYLOAD_SECRET = "ticket-24-integration-test-secret";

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

describe("Source processing", () => {
  it("enriches a pending Recipe through a deterministic successful adapter", async () => {
    const processing = createSourceProcessing({
      lookupTitle: async () => "Weeknight Gnocchi",
    });
    const saved = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/weeknight-gnocchi",
      processing,
    );

    await expect
      .poll(async () =>
        getRecipe(await createLocalReq({ user: alex }, payload), saved.id),
      )
      .toMatchObject({
        id: saved.id,
        title: "Weeknight Gnocchi",
        titleLookupStatus: "succeeded",
      });
  });

  it("returns a durable fallback before delayed processing enriches the same Recipe", async () => {
    let finishLookup: (title: string) => void = () => undefined;
    const lookupStarted = Promise.withResolvers<void>();
    const adapter: SourceProcessingAdapter = {
      lookupTitle: vi.fn(async () => {
        lookupStarted.resolve();
        return new Promise<string>((resolve) => {
          finishLookup = resolve;
        });
      }),
    };
    const processing = createSourceProcessing(adapter);
    const saved = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/slow-lasagne",
      processing,
    );

    await lookupStarted.promise;
    expect(saved).toMatchObject({
      title: "slow lasagne · recipes.example",
      titleLookupStatus: "pending",
    });
    const sourceId =
      typeof saved.source === "object" ? saved.source.id : saved.source;

    finishLookup("  Slow Lasagne from Nonna  ");

    await expect
      .poll(async () =>
        getRecipe(await createLocalReq({ user: alex }, payload), saved.id),
      )
      .toMatchObject({
        id: saved.id,
        source: sourceId,
        title: "Slow Lasagne from Nonna",
        titleLookupStatus: "succeeded",
      });
  });

  it("keeps a failed lookup as an attributed, usable link-only Recipe", async () => {
    const processing = createSourceProcessing({
      lookupTitle: async () => {
        throw new Error("Unsupported Source");
      },
    });
    const saved = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://unsupported.example/crispy-tofu",
      processing,
    );

    await expect
      .poll(async () =>
        getRecipe(await createLocalReq({ user: alex }, payload), saved.id),
      )
      .toMatchObject({
        id: saved.id,
        title: "crispy tofu · unsupported.example",
        titleLookupStatus: "failed",
        source: typeof saved.source === "object" ? saved.source.id : saved.source,
      });

    expect(saved.source).toMatchObject({
      url: "https://unsupported.example/crispy-tofu",
    });
  });

  it("cannot process a Recipe from another Household", async () => {
    const otherHousehold = await payload.create({
      collection: "households",
      data: { provisioningKey: `ticket-24-household-${randomUUID()}` },
    });
    const otherMembership = await payload.create({
      collection: "household-memberships",
      data: {
        provisioningKey: `ticket-24-member-${randomUUID()}`,
        displayName: "Morgan",
        household: otherHousehold.id,
      },
    });
    const otherSource = await payload.create({
      collection: "sources",
      data: {
        household: otherHousehold.id,
        identityKey: "prepared-by-hook",
        normalizedUrl: "prepared-by-hook",
        url: "https://other.example/private-recipe",
      },
    });
    const otherRecipe = await payload.create({
      collection: "recipes",
      data: {
        addedBy: otherMembership.id,
        household: otherHousehold.id,
        inTryQueue: true,
        judgment: "neutral",
        source: otherSource.id,
        title: "Private Recipe",
        titleLookupStatus: "pending",
      },
    });
    const lookupTitle = vi.fn(async () => "Leaked title");
    const processing = createSourceProcessing({ lookupTitle });

    await expect(
      processing.process(
        await createLocalReq({ user: alex }, payload),
        otherRecipe.id,
      ),
    ).rejects.toThrow();
    expect(lookupTitle).not.toHaveBeenCalled();

    const unchanged = await payload.findByID({
      collection: "recipes",
      id: otherRecipe.id,
    });
    expect(unchanged).toMatchObject({
      title: "Private Recipe",
      titleLookupStatus: "pending",
    });
  });

  it("rejects private network destinations in the page-title adapter", async () => {
    await expect(
      pageTitleSourceProcessingAdapter.lookupTitle({
        normalizedUrl: "http://127.0.0.1/private",
        url: "http://127.0.0.1/private",
      }),
    ).rejects.toThrow("non-public network address");
  });

  it("returns the usable Recipe when background job handoff fails", async () => {
    const queue = vi
      .spyOn(payload.jobs, "queue")
      .mockRejectedValueOnce(new Error("Queue unavailable"));

    const saved = await saveSourceUrl(
      await createLocalReq({ user: alex }, payload),
      "https://recipes.example/queue-fallback",
    );
    queue.mockRestore();

    expect(saved).toMatchObject({
      title: "queue fallback · recipes.example",
      titleLookupStatus: "failed",
      source: {
        url: "https://recipes.example/queue-fallback",
      },
    });
  });
});
