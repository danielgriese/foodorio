import { describe, expect, it } from "vitest";

import {
  buyAgainFilters,
  cellarVintages,
  filterWines,
  NO_WINE_FILTERS,
  parseWineFilters,
  type Wine,
  wineFacet,
  type WineFilters,
  wineHref,
} from "../../src/components/wine/wine-state";
import type { GrapeCatalog } from "../../src/wines/grape-catalog";
import { GRAPES } from "../../src/wines/grape-data";
import {
  type LabelAnswer,
  type LabelReadDeps,
  type LookupAnswer,
  readingFrom,
  readWineLabel,
} from "../../src/wines/label-read";
import {
  LABEL_ASPECT,
  labelCrop,
  likelyWines,
  normalizeWineText,
  wineIdentity,
} from "../../src/wines/wine-model";

const grapes = GRAPES.map(({ key, name }, id) => ({ id, key, name }));
const byName = new Map(
  GRAPES.flatMap((grape, index) =>
    [grape.name, ...grape.aliases.map((alias) => alias.text)].map(
      (name) => [normalizeWineText(name), grapes[index]] as const,
    ),
  ),
);
const catalog: GrapeCatalog = {
  grapes,
  byName: (written) => byName.get(normalizeWineText(written)) ?? null,
  byKey: (key) => grapes.find((grape) => grape.key === key) ?? null,
};

const none = { value: null, basis: null };
const printed = <Value>(value: Value) => ({ value, basis: "printed" as const });
const inferred = <Value>(value: Value) => ({ value, basis: "inferred" as const });
const label = (extra: Partial<LabelAnswer> = {}): LabelAnswer => ({
  wineCount: 1,
  labelBox: null,
  producer: printed("Château Desmirail"),
  name: none,
  vintage: none,
  grapes: [],
  appellation: none,
  classification: none,
  region: none,
  country: none,
  style: none,
  ...extra,
});
const lookup = (extra: Partial<LookupAnswer> = {}): LookupAnswer => ({
  grapes: [],
  printedGrapeKeys: [],
  appellation: null,
  region: null,
  country: null,
  style: null,
  ...extra,
});

describe("Grape catalog data", () => {
  it("has unique keys, and one Grape for each name", () => {
    const owners = new Map<string, string>();

    expect(new Set(GRAPES.map(({ key }) => key)).size).toBe(GRAPES.length);
    for (const grape of GRAPES) {
      for (const name of [grape.name, ...grape.aliases.map((alias) => alias.text)]) {
        const owner = owners.get(normalizeWineText(name));
        expect(owner ?? grape.key, name).toBe(grape.key);
        owners.set(normalizeWineText(name), grape.key);
      }
    }
  });

  it("maps the usual names and leaves ambiguous ones unmapped", () => {
    const key = (name: string) => catalog.byName(name)?.key;

    expect(key("Shiraz")).toBe("syrah");
    expect(key("SPÄTBURGUNDER")).toBe("pinot-noir");
    expect(key("Primitivo")).toBe(key("Zinfandel"));
    expect(key("Mueller Thurgau")).toBeUndefined();
    expect(key("Müller Thurgau")).toBe("muller-thurgau");
    for (const name of ["Muscat", "Moscato", "Traminer", "Alicante", "Johannisberger", "Pinot"]) {
      expect(key(name), name).toBeUndefined();
    }
  });
});

describe("Label reading rules", () => {
  it("marks inferred and looked-up values as Estimates, printed ones not", () => {
    const reading = readingFrom(
      label({ region: printed("Bordeaux"), country: inferred("fr"), vintage: printed(2014) }),
      lookup({
        region: "Médoc",
        style: "red",
        appellation: "Margaux",
        grapes: [{ name: "Cabernet Sauvignon", percent: 60, key: "cabernet-sauvignon" }],
      }),
      catalog,
    );

    expect(reading).toMatchObject({
      region: "Bordeaux",
      country: "FR",
      appellation: "Margaux",
      vintage: 2014,
      style: "red",
      grapes: [{ name: "Cabernet Sauvignon", share: 60, grapeKey: "cabernet-sauvignon" }],
    });
    expect([...reading.estimates].sort()).toEqual(["appellation", "country", "grapes", "style"]);
  });

  it("keeps printed grapes and uses the lookup only to map them", () => {
    const reading = readingFrom(
      label({ grapes: [{ name: "Uvarara", percent: null }, { name: "Hausrebe", percent: 200 }] }),
      lookup({
        grapes: [{ name: "Merlot", percent: 100, key: "merlot" }],
        printedGrapeKeys: [
          { name: "Uvarara", key: "uva-rara" },
          { name: "Hausrebe", key: "invented-key" },
        ],
      }),
      catalog,
    );

    expect(reading.grapes).toEqual([
      { name: "Uvarara", share: null, grapeKey: "uva-rara", grapeName: "Uva Rara" },
      { name: "Hausrebe", share: null, grapeKey: null, grapeName: null },
    ]);
    expect(reading.estimates).not.toContain("grapes");
  });

  it("guesses no grapes and no vintage", () => {
    const reading = readingFrom(
      label({ producer: none, appellation: printed("Somontano"), vintage: inferred(2019) }),
      lookup({ grapes: [{ name: "Merlot", percent: null, key: "merlot" }] }),
      catalog,
    );

    expect(reading.grapes).toEqual([]);
    expect(reading.vintage).toBeNull();
    expect(
      readingFrom(label({ vintage: printed(2999) }), null, catalog).vintage,
    ).toBeNull();
  });

  it("clears a name that is only the grape, the appellation or the producer", () => {
    const nameOf = (name: string, extra: Partial<LabelAnswer> = {}) => {
      const { name: kept, clearedName } = readingFrom(
        label({ name: printed(name), ...extra }),
        null,
        catalog,
      );
      return [kept, clearedName];
    };

    expect(nameOf("Haut-Médoc AOC", { appellation: printed("Haut-Médoc") })).toEqual([
      null,
      "Haut-Médoc AOC",
    ]);
    expect(nameOf("Grauburgunder")).toEqual([null, "Grauburgunder"]);
    expect(nameOf("CHATEAU DESMIRAIL")).toEqual([null, "CHATEAU DESMIRAIL"]);
    expect(nameOf("Initial")).toEqual(["Initial", null]);
  });

  it("reads without the lookup when the lookup fails, and says when the read fails", async () => {
    const photo = { mediaType: "image/jpeg" as const, data: "" };
    const deps = (answers: (() => unknown)[]): LabelReadDeps => ({
      configured: true,
      log: () => undefined,
      callModel: (async () => answers.shift()!()) as LabelReadDeps["callModel"],
    });
    const fail = () => {
      throw new Error("503");
    };

    await expect(readWineLabel([photo], catalog, deps([() => label(), fail]))).resolves.toMatchObject(
      { status: "read", reading: { producer: "Château Desmirail" } },
    );
    await expect(
      readWineLabel([photo], catalog, deps([fail, () => label(), () => lookup()])),
    ).resolves.toMatchObject({ status: "read" });
    await expect(readWineLabel([photo], catalog, deps([fail, fail]))).resolves.toEqual({
      status: "failed",
    });
    await expect(
      readWineLabel([photo], catalog, { ...deps([]), configured: false }),
    ).resolves.toEqual({ status: "off" });
  });
});

describe("Likely the same Wine", () => {
  const wines = [
    { producer: "Weingut Keller", name: "Von der Fels" },
    { producer: "Dr. Loosen", name: "Blauschiefer" },
    { producer: "Château Margaux" },
    { producer: "Château Desmirail" },
  ];

  it("finds another split and another spelling", () => {
    expect(likelyWines({ producer: "Keller", name: "von der Fels" }, wines)).toEqual([wines[0]]);
    expect(likelyWines({ producer: "Keller von der Fels" }, wines)).toEqual([wines[0]]);
    expect(likelyWines({ producer: "Dr Loosen", name: "Blauschiefr" }, wines)).toEqual([wines[1]]);
  });

  it("does not match on a word that many producers share", () => {
    expect(likelyWines({ producer: "Château Musar" }, wines)).toEqual([]);
    expect(likelyWines({ producer: "Weingut Müller" }, wines)).toEqual([]);
    expect(likelyWines({ producer: "" }, wines)).toEqual([]);
  });

  it("ignores case, accents and punctuation in the identity", () => {
    expect(wineIdentity({ producer: "Château d'Yquem", name: null })).toBe(
      wineIdentity({ producer: "CHATEAU D’YQUEM", name: "" }),
    );
    expect(wineIdentity({ producer: "A", name: "B" })).not.toBe(wineIdentity({ producer: "A B" }));
  });
});

describe("Label crop", () => {
  const photo = { width: 1500, height: 2000 };
  const inside = (crop: ReturnType<typeof labelCrop>) =>
    crop.x >= 0 &&
    crop.y >= 0 &&
    crop.x + crop.width <= photo.width &&
    crop.y + crop.height <= photo.height;

  it("cuts around the label in the portrait shape", () => {
    const crop = labelCrop([400, 300, 700, 700], photo);

    expect(crop.width / crop.height).toBeCloseTo(LABEL_ASPECT, 2);
    expect(crop.x).toBeLessThanOrEqual(450);
    expect(crop.x + crop.width).toBeGreaterThanOrEqual(1050);
    expect(crop.y).toBeLessThanOrEqual(800);
    expect(crop.y + crop.height).toBeGreaterThanOrEqual(1400);
    expect(inside(crop)).toBe(true);
  });

  it("uses the centre when the box is missing, tiny or out of range", () => {
    const centre = labelCrop(null, photo);

    expect(inside(centre)).toBe(true);
    for (const box of [[1, 2, 3], [0, 0, 100, 100], [0, 0, 1200, 900], [800, 100, 200, 900]]) {
      expect(labelCrop(box, photo)).toEqual(centre);
    }
  });
});

describe("Wine filters", () => {
  let id = 0;
  const wine = (extra: Partial<Wine>): Wine => ({
    id: (id += 1),
    producer: `Producer ${id}`,
    name: null,
    style: null,
    region: null,
    country: null,
    appellation: null,
    imageUrl: null,
    largeImageUrl: null,
    backImageUrl: null,
    judgment: "unrated",
    grapes: [],
    estimates: [],
    bottles: [],
    purchases: [],
    notes: [],
    createdAt: `2026-12-${10 + id}T00:00:00.000Z`,
    ...extra,
  });
  const bottle = (vintage: number | null, takenOutOn: string | null = null) => ({
    id: (id += 1),
    vintage,
    takenOutOn,
  });
  const bought = (shopId: number) => ({
    id: 1,
    count: 1,
    vintage: null,
    shopId,
    pricePerBottle: null,
    purchasedOn: null,
  });
  const shops = [{ id: 7, name: "Alex Wine Shop", url: null }];
  const gone = wine({ judgment: "favorite", bottles: [bottle(2019, "2026-12-01")], purchases: [bought(7)] });
  const stocked = wine({
    judgment: "favorite",
    region: "Mosel",
    bottles: [bottle(null), bottle(2020), bottle(2021), bottle(2021)],
    purchases: [bought(7)],
    grapes: [{ name: "Shiraz", share: null, grapeKey: "syrah", grapeName: "Syrah" }],
  });
  const bad = wine({ judgment: "notForUs", notes: [{ id: 1, text: "Corked", mine: true, place: "Osteria", vintage: null, notedOn: null, author: null }] });
  const wines = [gone, stocked, bad];
  const all: WineFilters = { ...NO_WINE_FILTERS, text: "", sort: "recent" };
  const ids = (filters: Partial<WineFilters>) =>
    filterWines(wines, { ...all, ...filters }).map((row) => row.id);

  it("counts the Bottles in the Cellar by vintage", () => {
    expect(cellarVintages(stocked)).toEqual([
      { vintage: 2021, count: 2 },
      { vintage: 2020, count: 1 },
      { vintage: null, count: 1 },
    ]);
    expect(cellarVintages(gone)).toEqual([]);
  });

  it("combines filters and shows the empty Favorites of a Shop", () => {
    expect(ids({})).toEqual([bad.id, stocked.id, gone.id]);
    expect(ids(buyAgainFilters(7))).toEqual([gone.id]);
    expect(ids({ hideNotForUs: true })).not.toContain(bad.id);
    expect(ids({ text: "syrah mosel" })).toEqual([stocked.id]);
    expect(ids({ text: "osteria" })).toEqual([bad.id]);
  });

  it("counts an option under the other filters", () => {
    const facet = wineFacet(wines, shops, { ...all, stock: "empty", shops: ["7"] }, "judgments");

    expect(facet).toEqual([
      { value: "favorite", label: "favorite", count: 1 },
      { value: "notForUs", label: "notForUs", count: 0 },
    ]);
    expect(wineFacet(wines, shops, all, "shops")).toEqual([
      { value: "7", label: "Alex Wine Shop", count: 2 },
    ]);
  });

  it("writes the filters to the URL and reads them back", () => {
    const filters: WineFilters = {
      text: "von der",
      stock: "empty",
      judgments: ["good", "favorite"],
      hideNotForUs: true,
      styles: ["red"],
      grapes: ["syrah"],
      countries: ["DE"],
      regions: ["mosel, saar"],
      shops: ["7"],
      sort: "producer",
    };
    const href = wineHref("/wine/all", filters);

    expect(parseWineFilters(new URLSearchParams(href.split("?")[1]))).toEqual(filters);
    expect(wineHref("/wine/all", all)).toBe("/wine/all");
  });
});
