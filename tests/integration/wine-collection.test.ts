import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { syncGrapeCatalog } from "../../src/wines/grape-catalog";
import {
  addWineNote,
  addWinePurchase,
  deleteWine,
  deleteWineNote,
  deleteWinePurchase,
  listWineCollection,
  mergeWines,
  putBottleBack,
  saveWineCapture,
  setWineJudgment,
  takeOutBottle,
  updateWine,
  updateWinePurchase,
  updateWineShop,
  type WineCaptureInput,
} from "../../src/wines/wine-collection";

await createPostgresTestDatabase("foodorio_wine_test");
process.env.PAYLOAD_SECRET = "wine-collection-integration-test-secret";

let payload: Payload;
let alex: TypedUser;
let sam: TypedUser;
let outsider: TypedUser;
let count = 0;

const reqOf = (user: TypedUser) => createLocalReq({ user }, payload);
/** A Wine with a producer of its own, so the tests do not depend on each other. */
const capture = async (extra: Partial<WineCaptureInput> = {}, user: TypedUser = alex) =>
  saveWineCapture(await reqOf(user), {
    wine: { producer: `Producer ${(count += 1)}` },
    ...extra,
  });
const collection = async (user: TypedUser = alex) => listWineCollection(await reqOf(user));
const wineOf = async (id: number, user: TypedUser = alex) => {
  const wine = (await collection(user)).wines.find((candidate) => candidate.id === id);
  if (!wine) throw new Error(`Wine ${id} is not in the collection.`);
  return wine;
};
const inCellar = async (id: number) =>
  (await wineOf(id)).bottles.filter((bottle) => !bottle.takenOutOn);

async function login(username: string, password: string): Promise<TypedUser> {
  const { user } = await payload.login({
    collection: "product-accesses",
    data: { username, password },
  });
  if (!user) throw new Error(`Expected ${username} to authenticate.`);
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
    data: { email: "operator@example.test", password: "operator-test-password" },
  });
  await provisionTrialHousehold(payload, {
    origin: "http://localhost:3000",
    accessKeys: { alex: "trial-access-alex", sam: "trial-access-sam" },
  });
  alex = await login("trial-member-alex-access", "trial-access-alex");
  sam = await login("trial-member-sam-access", "trial-access-sam");

  const household = await payload.create({
    collection: "households",
    data: { provisioningKey: "wine-other-household" },
  });
  const membership = await payload.create({
    collection: "household-memberships",
    data: { provisioningKey: "wine-robin", household: household.id, displayName: "Robin" },
  });
  await payload.create({
    collection: "product-accesses",
    data: {
      provisioningKey: "wine-robin-access",
      accessKey: "wine-robin-key",
      username: "wine-robin-access",
      password: "wine-access-robin",
      membership: membership.id,
    },
  });
  outsider = await login("wine-robin-access", "wine-access-robin");
  await syncGrapeCatalog(payload);
});

afterAll(async () => {
  await payload?.destroy();
});

describe("Grape catalog", () => {
  it("syncs again without a change", async () => {
    const again = await syncGrapeCatalog(payload);

    expect(again).toMatchObject({ created: 0, updated: 0 });
    expect(again.unchanged).toBeGreaterThan(150);
  });
});

describe("Wine Capture", () => {
  it("saves a Wine with its mapped Wine grapes, Estimates, and purchase", async () => {
    const id = await capture({
      wine: {
        producer: "  Weingut   Keller ",
        name: "Von der Fels",
        style: "white",
        grapes: [
          { name: "Grauburgunder", share: 80 },
          { name: "Hausrebe" },
          { name: "Cabertin Neu", grapeKey: "cabertin" },
        ],
        region: "Rheinhessen",
        country: "DE",
        // The appellation is empty, so it cannot be an Estimate.
        estimates: ["region", "appellation"],
      },
      purchase: {
        count: 3,
        vintage: 2021,
        shopName: "Alex Wine Shop",
        pricePerBottle: 24.9,
        purchasedOn: "2026-12-01",
      },
    });
    const wine = await wineOf(id, sam);
    const { shops } = await collection();

    expect(wine).toMatchObject({
      producer: "Weingut Keller",
      judgment: "unrated",
      estimates: ["region"],
      grapes: [
        { name: "Grauburgunder", share: 80, grapeKey: "pinot-gris" },
        { name: "Hausrebe", share: null, grapeKey: null },
        { name: "Cabertin Neu", grapeKey: "cabertin" },
      ],
      purchases: [{ count: 3, vintage: 2021, pricePerBottle: 24.9, purchasedOn: "2026-12-01" }],
    });
    expect(wine.bottles).toHaveLength(3);
    expect(shops.find(({ id }) => id === wine.purchases[0].shopId)?.name).toBe("Alex Wine Shop");
  });

  it("refuses a second Wine with the same producer and name", async () => {
    await capture({ wine: { producer: "Château Musar", name: "Rouge" } });

    await expect(
      capture({ wine: { producer: "chateau musar", name: "ROUGE" } }),
    ).rejects.toThrow("already in your Wine collection");
    // Without the name it is another Wine.
    await expect(capture({ wine: { producer: "Château Musar" } })).resolves.toBeGreaterThan(0);
  });

  it("adds to the Wine the member picked and keeps its values", async () => {
    const id = await capture({ wine: { producer: "Picked", region: "Mosel" } });
    const same = await capture({
      wineId: id,
      wine: { producer: "Pickd", region: "Pfalz" },
      note: { text: "Again good", vintage: 2020, notedOn: "2026-12-20", place: "Osteria" },
      judgment: "favorite",
    });

    expect(same).toBe(id);
    expect(await wineOf(id)).toMatchObject({
      producer: "Picked",
      region: "Mosel",
      judgment: "favorite",
      bottles: [],
      notes: [{ text: "Again good", vintage: 2020, place: "Osteria", mine: true }],
    });
  });

  it("saves nothing when a part of it is not valid", async () => {
    const before = (await collection()).wines.length;

    await expect(capture({ purchase: { count: 0 } })).rejects.toThrow("number of Bottles");
    await expect(capture({ purchase: { count: 1, vintage: 3020 } })).rejects.toThrow("vintage");
    await expect(capture({ wine: { producer: "  " } })).rejects.toThrow("producer");
    expect((await collection()).wines).toHaveLength(before);
  });
});

describe("Cellar", () => {
  it("takes out one Bottle of a vintage and puts it back", async () => {
    const id = await capture({ purchase: { count: 2, vintage: 2019 } });
    await addWinePurchase(await reqOf(alex), id, { count: 1 });

    const bottle = await takeOutBottle(await reqOf(sam), id, 2019, "2026-12-23");
    expect((await wineOf(id)).bottles.find((row) => row.id === bottle)).toMatchObject({
      vintage: 2019,
      takenOutOn: "2026-12-23",
    });
    expect(await inCellar(id)).toHaveLength(2);

    await putBottleBack(await reqOf(alex), bottle);
    expect(await inCellar(id)).toHaveLength(3);

    await takeOutBottle(await reqOf(alex), id, null);
    await expect(takeOutBottle(await reqOf(alex), id, null)).rejects.toThrow("No Bottle");
  });

  it("gives the last Bottle to one of two members", async () => {
    const id = await capture({ purchase: { count: 1 } });
    const results = await Promise.allSettled([
      takeOutBottle(await reqOf(alex), id, null),
      takeOutBottle(await reqOf(sam), id, null),
    ]);

    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(await inCellar(id)).toHaveLength(0);
  });

  it("changes only the Bottles that are still in the Cellar", async () => {
    const id = await capture({ purchase: { count: 3, vintage: 2018 } });
    const [purchase] = (await wineOf(id)).purchases;
    await takeOutBottle(await reqOf(alex), id, 2018);
    await takeOutBottle(await reqOf(alex), id, 2018);

    await expect(
      updateWinePurchase(await reqOf(alex), purchase.id, { count: 1 }),
    ).rejects.toThrow("cannot be lower than 2");
    await updateWinePurchase(await reqOf(alex), purchase.id, { count: 5, vintage: 2020 });

    const { bottles } = await wineOf(id);
    expect(bottles.filter((row) => row.takenOutOn).map((row) => row.vintage)).toEqual([2018, 2018]);
    expect(bottles.filter((row) => !row.takenOutOn).map((row) => row.vintage)).toEqual([
      2020, 2020, 2020,
    ]);

    await deleteWinePurchase(await reqOf(alex), purchase.id);
    const after = await wineOf(id);
    expect(after.purchases).toEqual([]);
    expect(after.bottles).toHaveLength(2);
  });

  it("reuses a Shop in another spelling and keeps only web links", async () => {
    const first = await capture({ purchase: { count: 1, shopName: "Vinothek Süd" } });
    const second = await capture({ purchase: { count: 1, shopName: "vinothek sud" } });
    const shopId = (await wineOf(first)).purchases[0].shopId!;

    expect((await wineOf(second)).purchases[0].shopId).toBe(shopId);
    await updateWineShop(await reqOf(alex), shopId, "vinothek.example");
    expect((await collection()).shops.find(({ id }) => id === shopId)?.url).toBe(
      "https://vinothek.example/",
    );
    await expect(
      updateWineShop(await reqOf(alex), shopId, "javascript:alert(1)"),
    ).rejects.toThrow("not a web link");
  });
});

describe("Wine changes", () => {
  it("merges two Wines into one", async () => {
    const from = await capture({ purchase: { count: 2 }, judgment: "good" });
    const into = await capture({ purchase: { count: 1 }, note: { text: "Kept" } });

    await mergeWines(await reqOf(alex), from, into);

    const { wines } = await collection();
    expect(wines.some(({ id }) => id === from)).toBe(false);
    expect(wines.find(({ id }) => id === into)).toMatchObject({ judgment: "good" });
    expect(await inCellar(into)).toHaveLength(3);
    await expect(mergeWines(await reqOf(alex), into, into)).rejects.toThrow("another Wine");
  });

  it("edits a Wine but not into another one", async () => {
    const id = await capture({ wine: { producer: "Edit me", region: "Pfalz", estimates: ["region"] } });
    await capture({ wine: { producer: "Taken" } });

    await updateWine(await reqOf(alex), id, { producer: "Edited", region: "Nahe", estimates: [] });
    expect(await wineOf(id)).toMatchObject({ producer: "Edited", region: "Nahe", estimates: [] });
    await expect(updateWine(await reqOf(alex), id, { producer: "TAKEN" })).rejects.toThrow(
      "already in your Wine collection",
    );
  });

  it("lets a member delete only their own Wine note", async () => {
    const id = await capture({ note: { text: "Mine" } });
    const [note] = (await wineOf(id)).notes;

    expect((await wineOf(id, sam)).notes[0].mine).toBe(false);
    await expect(deleteWineNote(await reqOf(sam), note.id)).rejects.toThrow("your own");
    await deleteWineNote(await reqOf(alex), note.id);
    expect((await wineOf(id)).notes).toEqual([]);
    await expect(addWineNote(await reqOf(alex), id, { text: " " })).rejects.toThrow("Write");
  });

  it("deletes a Wine with everything that belongs to it", async () => {
    const id = await capture({ purchase: { count: 2 }, note: { text: "Bye" } });
    await deleteWine(await reqOf(alex), id);

    for (const slug of ["wine-bottles", "wine-purchases", "wine-notes"] as const) {
      const { totalDocs } = await payload.count({ collection: slug, where: { wine: { equals: id } } });
      expect(totalDocs).toBe(0);
    }
  });
});

describe("Household isolation", () => {
  it("hides the collection from another Household and refuses every change", async () => {
    const id = await capture({
      purchase: { count: 1, shopName: "Private Shop" },
      note: { text: "Private" },
    });
    const wine = await wineOf(id);
    const other = await capture({ wine: { producer: "Robin's" } }, outsider);
    const view = await collection(outsider);

    expect(view.wines.map((row) => row.id)).toEqual([other]);
    expect(view.shops).toEqual([]);

    const attempts = [
      async () => updateWine(await reqOf(outsider), id, { producer: "X" }),
      async () => setWineJudgment(await reqOf(outsider), id, "notForUs"),
      async () => deleteWine(await reqOf(outsider), id),
      async () => mergeWines(await reqOf(outsider), id, other),
      async () => mergeWines(await reqOf(outsider), other, id),
      async () => addWinePurchase(await reqOf(outsider), id, { count: 1 }),
      async () => updateWinePurchase(await reqOf(outsider), wine.purchases[0].id, { count: 9 }),
      async () => deleteWinePurchase(await reqOf(outsider), wine.purchases[0].id),
      async () => takeOutBottle(await reqOf(outsider), id, null),
      async () => putBottleBack(await reqOf(outsider), wine.bottles[0].id),
      async () => addWineNote(await reqOf(outsider), id, { text: "X" }),
      async () => deleteWineNote(await reqOf(outsider), wine.notes[0].id),
      async () => updateWineShop(await reqOf(outsider), wine.purchases[0].shopId!, "x.example"),
      async () => capture({ wineId: id }, outsider),
    ];
    for (const attempt of attempts) {
      await expect(attempt()).rejects.toThrow("no longer in your Wine collection");
    }
    expect(await wineOf(id)).toEqual(wine);
  });

  it("keeps members out of the raw collections of others", async () => {
    await capture();
    const { docs } = await payload.find({
      collection: "wines",
      overrideAccess: false,
      user: outsider,
      depth: 0,
      pagination: false,
    });
    const own = (await collection(outsider)).wines.map(({ id }) => id);

    expect(docs.map(({ id }) => id).sort()).toEqual(own.sort());
    await expect(
      payload.create({
        collection: "wine-shops",
        overrideAccess: false,
        user: alex,
        data: { name: "Direct", nameKey: "direct" } as never,
      }),
    ).rejects.toThrow();
  });
});
