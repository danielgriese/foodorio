import { sql } from "@payloadcms/db-postgres";
import {
  commitTransaction,
  initTransaction,
  killTransaction,
  type PayloadRequest,
  type Where,
} from "payload";

import {
  relationshipId,
  requireActiveHouseholdMembership,
  type ActiveHouseholdMembership,
} from "../access/household-access";
import { memberMessage } from "../i18n/server-messages";
import { storeMemberPhoto, type MemberPhotoUpload } from "../media/media-storage";
import type { Media, Wine as StoredWine, WineBottle, WineNote, WinePurchase } from "../payload-types";
import { isPlanDate } from "../recipes/plan-dates";
import { loadGrapeCatalog } from "./grape-catalog";
import {
  isVintage,
  isWineCountry,
  normalizeWineText,
  WINE_ESTIMATE_FIELDS,
  WINE_JUDGMENTS,
  WINE_LIMITS,
  WINE_STYLES,
  type WineCountry,
  type WineEstimateField,
  wineIdentity,
  type WineJudgment,
  type WineStyle,
  wineTitle,
} from "./wine-model";

/**
 * The Household's Wine collection (CONTEXT.md): every read and write of
 * Wines, Bottles, Wine purchases, Shops, and Wine notes.
 *
 * Interface:
 * - `listWineCollection(req)`: the whole collection. A Household has some
 *   hundred Wines at most, so the client loads all of it and filters there.
 * - `saveWineCapture`: ends a Wine Capture in one step.
 * - `updateWine`, `setWineJudgment`, `mergeWines`, `deleteWine`
 * - `addWinePurchase`, `updateWinePurchase`, `deleteWinePurchase`
 * - `takeOutBottle`, `putBottleBack`
 * - `addWineNote`, `deleteWineNote`, `updateWineShop`
 *
 * Rules:
 * - The member's active Household is the boundary. `inHousehold` finds a
 *   record by id AND Household, so a foreign id reads as "not found".
 * - Writes of one Household run one after the other (`write`), so two
 *   members cannot take out the same Bottle or create one Wine twice.
 * - A Wine purchase owns its Bottles in the Cellar: a changed or deleted
 *   Wine purchase changes those, never a Bottle already taken out.
 */

export type WineGrapeInput = { name: string; share?: number | null; grapeKey?: string | null };
export type WineInput = {
  producer: string;
  name?: string | null;
  style?: WineStyle | null;
  grapes?: WineGrapeInput[] | null;
  region?: string | null;
  country?: string | null;
  appellation?: string | null;
  /** Fields whose value is still Foodorio's, not the member's. */
  estimates?: WineEstimateField[] | null;
};
export type WinePurchaseInput = {
  count: number;
  vintage?: number | null;
  /** The name of a Shop; a new name creates the Shop. */
  shopName?: string | null;
  pricePerBottle?: number | null;
  /** `YYYY-MM-DD` */
  purchasedOn?: string | null;
};
export type WineNoteInput = {
  text?: string | null;
  vintage?: number | null;
  notedOn?: string | null;
  place?: string | null;
};
export type WineCaptureInput = {
  /** The Wine the member picked in "Is this your Wine?", or null for a new one. */
  wineId?: number | null;
  wine: WineInput;
  /** For a picked Wine: replace its label images with the new photos. */
  useNewImage?: boolean;
  purchase?: WinePurchaseInput | null;
  note?: WineNoteInput | null;
  judgment?: WineJudgment | null;
};

export type WineView = {
  id: number;
  producer: string;
  name: string | null;
  style: WineStyle | null;
  grapes: { name: string; share: number | null; grapeKey: string | null; grapeName: string | null }[];
  region: string | null;
  country: string | null;
  appellation: string | null;
  judgment: WineJudgment;
  estimates: WineEstimateField[];
  imageUrl: string | null;
  largeImageUrl: string | null;
  backImageUrl: string | null;
  createdAt: string;
  bottles: { id: number; vintage: number | null; takenOutOn: string | null }[];
  purchases: {
    id: number;
    count: number;
    vintage: number | null;
    shopId: number | null;
    pricePerBottle: number | null;
    purchasedOn: string | null;
  }[];
  notes: {
    id: number;
    text: string | null;
    vintage: number | null;
    notedOn: string | null;
    place: string | null;
    /** Null for a Former member. */
    author: string | null;
    mine: boolean;
  }[];
};
export type WineShopView = { id: number; name: string; url: string | null };
export type WineCollectionView = { wines: WineView[]; shops: WineShopView[] };

type WineSlug = "wines" | "wine-shops" | "wine-purchases" | "wine-bottles" | "wine-notes";

const day = (stored: string | null | undefined) => stored?.slice(0, 10) ?? null;
const today = () => new Date().toISOString().slice(0, 10);

// ---------------------------------------------------------------- reads

const mediaOf = (value: StoredWine["frontImage"]): Media | null =>
  value && typeof value === "object" ? value : null;

export async function listWineCollection(req: PayloadRequest): Promise<WineCollectionView> {
  const { householdId, membershipId } = await requireActiveHouseholdMembership(req);
  const all = <Slug extends WineSlug>(collection: Slug, depth = 0) =>
    req.payload.find({
      collection,
      where: { household: { equals: householdId } },
      sort: "id",
      pagination: false,
      depth,
      overrideAccess: true,
      req,
    });
  const [wines, shops, purchases, bottles, notes, members, catalog] = await Promise.all([
    all("wines", 1),
    all("wine-shops"),
    all("wine-purchases"),
    all("wine-bottles"),
    all("wine-notes"),
    req.payload.find({
      collection: "household-memberships",
      where: { household: { equals: householdId } },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    }),
    loadGrapeCatalog(req.payload, req),
  ]);
  const byWine = <Doc extends { wine: number | StoredWine }>(docs: Doc[]) => {
    const groups = new Map<number, Doc[]>();
    for (const doc of docs) {
      const id = Number(relationshipId(doc.wine));
      groups.set(id, [...(groups.get(id) ?? []), doc]);
    }
    return groups;
  };
  const purchasesOf = byWine(purchases.docs as WinePurchase[]);
  const bottlesOf = byWine(bottles.docs as WineBottle[]);
  const notesOf = byWine(notes.docs as WineNote[]);
  const activeNames = new Map(
    members.docs
      .filter((member) => !member.endedAt)
      .map((member) => [Number(member.id), member.displayName]),
  );
  const grapeById = new Map(catalog.grapes.map((grape) => [grape.id, grape]));

  return {
    shops: shops.docs
      .map(({ id, name, url }) => ({ id, name, url: url ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
    wines: (wines.docs as StoredWine[]).map((wine) => {
      const front = mediaOf(wine.frontImage);
      const back = mediaOf(wine.backImage);

      return {
        id: wine.id,
        producer: wine.producer,
        name: wine.name ?? null,
        style: wine.style ?? null,
        grapes: (wine.grapes ?? []).map((row) => {
          const grape = row.grape ? grapeById.get(Number(relationshipId(row.grape))) : undefined;
          return {
            name: row.name,
            share: row.share ?? null,
            grapeKey: grape?.key ?? null,
            grapeName: grape?.name ?? null,
          };
        }),
        region: wine.region ?? null,
        country: wine.country ?? null,
        appellation: wine.appellation ?? null,
        judgment: wine.judgment,
        estimates: wine.estimates ?? [],
        imageUrl: front?.sizes?.card?.url ?? front?.url ?? null,
        largeImageUrl: front?.sizes?.hero?.url ?? front?.url ?? null,
        backImageUrl: back?.sizes?.hero?.url ?? back?.url ?? null,
        createdAt: wine.createdAt,
        bottles: (bottlesOf.get(wine.id) ?? []).map((bottle) => ({
          id: bottle.id,
          vintage: bottle.vintage ?? null,
          takenOutOn: day(bottle.takenOutOn),
        })),
        purchases: (purchasesOf.get(wine.id) ?? []).map((purchase) => ({
          id: purchase.id,
          count: purchase.count,
          vintage: purchase.vintage ?? null,
          shopId: purchase.shop ? Number(relationshipId(purchase.shop)) : null,
          pricePerBottle: purchase.pricePerBottle ?? null,
          purchasedOn: day(purchase.purchasedOn),
        })),
        notes: (notesOf.get(wine.id) ?? []).map((note) => {
          const author = Number(relationshipId(note.membership));
          return {
            id: note.id,
            text: note.text ?? null,
            vintage: note.vintage ?? null,
            notedOn: day(note.notedOn),
            place: note.place ?? null,
            author: activeNames.get(author) ?? null,
            mine: author === Number(membershipId),
          };
        }),
      };
    }),
  };
}

// --------------------------------------------------------------- writes

const HOUSEHOLD_LOCK = 7469;

/** Runs one change of the Household's Wine collection, all or nothing. */
async function write<Result>(
  req: PayloadRequest,
  operation: (active: ActiveHouseholdMembership) => Promise<Result>,
): Promise<Result> {
  const active = await requireActiveHouseholdMembership(req);
  const owns = await initTransaction(req);

  try {
    const transactionId = await req.transactionID;
    const session = transactionId ? req.payload.db.sessions?.[transactionId] : undefined;

    if (!session) {
      throw new Error("A Wine collection change needs a database transaction.");
    }
    await (session.db as { execute: (query: unknown) => Promise<unknown> }).execute(
      sql`SELECT pg_advisory_xact_lock(${HOUSEHOLD_LOCK}, ${Number(active.householdId)})`,
    );

    const result = await operation(active);
    if (owns) {
      await commitTransaction(req);
    }
    return result;
  } catch (error) {
    await killTransaction(req);
    throw error;
  }
}

/** A record of the member's own Household, or a "not found" message. */
async function inHousehold<Slug extends WineSlug>(
  req: PayloadRequest,
  active: ActiveHouseholdMembership,
  collection: Slug,
  id: number,
) {
  const { docs } = await req.payload.find({
    collection,
    where: { and: [{ id: { equals: id } }, { household: { equals: active.householdId } }] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  });

  if (!docs[0]) {
    throw new Error(memberMessage("wine.notFound"));
  }
  return docs[0];
}

function text(value: string | null | undefined, max: number = WINE_LIMITS.text): string | null {
  const trimmed = value?.replace(/[^\S\n]+/g, " ").trim() || null;

  if (trimmed && trimmed.length > max) {
    throw new Error(memberMessage("wine.textTooLong", { max }));
  }
  return trimmed;
}

function vintageOf(value: number | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (!isVintage(value)) {
    throw new Error(memberMessage("wine.vintageInvalid"));
  }
  return value;
}

function dateOf(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  if (!isPlanDate(value)) {
    throw new Error(memberMessage("wine.dateInvalid"));
  }
  return `${value}T00:00:00.000Z`;
}

function oneOf<Value extends string>(values: readonly Value[], value: unknown): Value | null {
  return values.includes(value as Value) ? (value as Value) : null;
}

async function wineData(req: PayloadRequest, active: ActiveHouseholdMembership, input: WineInput) {
  const producer = text(input.producer);

  if (!producer || !normalizeWineText(producer)) {
    throw new Error(memberMessage("wine.producerMissing"));
  }

  const name = text(input.name);
  const catalog = await loadGrapeCatalog(req.payload, req);
  const grapes = (input.grapes ?? []).slice(0, WINE_LIMITS.grapes).flatMap((row) => {
    const written = text(row.name);
    if (!written) {
      return [];
    }
    const share = row.share ?? null;
    if (share !== null && !(share > 0 && share <= 100)) {
      throw new Error(memberMessage("wine.shareInvalid"));
    }
    // An approved name wins; else the confident model pick of the Capture.
    const grape = catalog.byName(written) ?? (row.grapeKey ? catalog.byKey(row.grapeKey) : null);
    return [{ name: written, share, grape: grape?.id ?? null }];
  });
  const data = {
    producer,
    name,
    identityKey: `${active.householdId}:${wineIdentity({ producer, name })}`,
    style: oneOf(WINE_STYLES, input.style),
    grapes,
    region: text(input.region),
    country: isWineCountry(input.country) ? (input.country as WineCountry) : null,
    appellation: text(input.appellation),
  };
  const filled = (field: WineEstimateField) =>
    field === "grapes" ? data.grapes.length > 0 : data[field] !== null;

  return {
    ...data,
    // An empty field holds no Estimate.
    estimates: WINE_ESTIMATE_FIELDS.filter(
      (field) => input.estimates?.includes(field) && filled(field),
    ),
  };
}

async function requireFreeIdentity(req: PayloadRequest, identityKey: string, exceptId?: number) {
  const { docs } = await req.payload.find({
    collection: "wines",
    where: { identityKey: { equals: identityKey } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  });

  if (docs[0] && docs[0].id !== exceptId) {
    throw new Error(memberMessage("wine.exists", { name: wineTitle(docs[0]) }));
  }
}

async function shopId(
  req: PayloadRequest,
  active: ActiveHouseholdMembership,
  shopName: string | null | undefined,
): Promise<number | null> {
  const name = text(shopName);
  if (!name) {
    return null;
  }

  const nameKey = `${active.householdId}:${normalizeWineText(name) || name.toLowerCase()}`;
  const { docs } = await req.payload.find({
    collection: "wine-shops",
    where: { nameKey: { equals: nameKey } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  });

  return (
    docs[0]?.id ??
    (
      await req.payload.create({
        collection: "wine-shops",
        data: { household: Number(active.householdId), name, nameKey },
        depth: 0,
        overrideAccess: true,
        req,
      })
    ).id
  );
}

async function purchaseData(
  req: PayloadRequest,
  active: ActiveHouseholdMembership,
  input: WinePurchaseInput,
) {
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > WINE_LIMITS.bottles) {
    throw new Error(memberMessage("wine.countInvalid", { max: WINE_LIMITS.bottles }));
  }
  const price = input.pricePerBottle ?? null;
  if (price !== null && !(price >= 0 && price <= WINE_LIMITS.price)) {
    throw new Error(memberMessage("wine.priceInvalid"));
  }

  return {
    count: input.count,
    vintage: vintageOf(input.vintage),
    pricePerBottle: price === null ? null : Math.round(price * 100) / 100,
    purchasedOn: dateOf(input.purchasedOn),
    shop: await shopId(req, active, input.shopName),
  };
}

async function addBottles(
  req: PayloadRequest,
  active: ActiveHouseholdMembership,
  purchase: { id: number; wine: number; vintage: number | null },
  count: number,
) {
  for (let index = 0; index < count; index += 1) {
    await req.payload.create({
      collection: "wine-bottles",
      data: {
        household: Number(active.householdId),
        wine: purchase.wine,
        vintage: purchase.vintage,
        purchase: purchase.id,
      },
      depth: 0,
      overrideAccess: true,
      req,
    });
  }
}

async function createPurchase(
  req: PayloadRequest,
  active: ActiveHouseholdMembership,
  wineId: number,
  input: WinePurchaseInput,
) {
  const data = await purchaseData(req, active, input);
  const purchase = await req.payload.create({
    collection: "wine-purchases",
    data: { household: Number(active.householdId), wine: wineId, ...data },
    depth: 0,
    overrideAccess: true,
    req,
  });
  await addBottles(
    req,
    active,
    { id: purchase.id, wine: wineId, vintage: data.vintage },
    data.count,
  );
}

async function createNote(
  req: PayloadRequest,
  active: ActiveHouseholdMembership,
  wineId: number,
  input: WineNoteInput,
) {
  await req.payload.create({
    collection: "wine-notes",
    data: {
      household: Number(active.householdId),
      wine: wineId,
      membership: Number(active.membershipId),
      text: text(input.text, WINE_LIMITS.note),
      vintage: vintageOf(input.vintage),
      notedOn: dateOf(input.notedOn),
      place: text(input.place),
    },
    depth: 0,
    overrideAccess: true,
    req,
  });
}

/**
 * Ends a Wine Capture: creates the Wine or uses the one the member picked,
 * and adds the Wine purchase or the Wine note. Returns the Wine's id.
 */
export async function saveWineCapture(
  req: PayloadRequest,
  input: WineCaptureInput,
  photos: { front?: MemberPhotoUpload | null; back?: MemberPhotoUpload | null } = {},
): Promise<number> {
  return write(req, async (active) => {
    const existing = input.wineId
      ? await inHousehold(req, active, "wines", input.wineId)
      : null;
    const data = existing ? null : await wineData(req, active, input.wine);

    if (data) {
      await requireFreeIdentity(req, data.identityKey);
    }

    const title = wineTitle(existing ?? data!);
    const store = (photo: MemberPhotoUpload | null | undefined) =>
      photo ? storeMemberPhoto(req, photo, title) : null;
    const judgment = oneOf(WINE_JUDGMENTS, input.judgment);
    let wineId: number;

    if (data) {
      const wine = await req.payload.create({
        collection: "wines",
        data: {
          ...data,
          household: Number(active.householdId),
          judgment: judgment ?? "unrated",
          frontImage: await store(photos.front),
          backImage: await store(photos.back),
        },
        depth: 0,
        overrideAccess: true,
        req,
      });
      wineId = wine.id;
    } else {
      wineId = existing!.id;
      const front = input.useNewImage ? await store(photos.front) : null;
      const back = input.useNewImage ? await store(photos.back) : null;
      await req.payload.update({
        collection: "wines",
        id: wineId,
        data: {
          ...(judgment ? { judgment } : {}),
          ...(front ? { frontImage: front } : {}),
          ...(back ? { backImage: back } : {}),
        },
        depth: 0,
        overrideAccess: true,
        req,
      });
    }

    if (input.purchase) {
      await createPurchase(req, active, wineId, input.purchase);
    }
    if (input.note) {
      await createNote(req, active, wineId, input.note);
    }
    return wineId;
  });
}

export async function updateWine(req: PayloadRequest, wineId: number, input: WineInput) {
  return write(req, async (active) => {
    const wine = await inHousehold(req, active, "wines", wineId);
    const data = await wineData(req, active, input);

    await requireFreeIdentity(req, data.identityKey, wine.id);
    await req.payload.update({
      collection: "wines",
      id: wine.id,
      data,
      depth: 0,
      overrideAccess: true,
      req,
    });
    return true;
  });
}

export async function setWineJudgment(
  req: PayloadRequest,
  wineId: number,
  judgment: WineJudgment,
) {
  return write(req, async (active) => {
    const wine = await inHousehold(req, active, "wines", wineId);
    await req.payload.update({
      collection: "wines",
      id: wine.id,
      data: { judgment },
      depth: 0,
      overrideAccess: true,
      req,
    });
    return true;
  });
}

/** Deletes every record of one Wine that matches `where`. */
async function deleteAll(req: PayloadRequest, collection: WineSlug, where: Where) {
  const { errors } = await req.payload.delete({
    collection,
    where,
    depth: 0,
    overrideAccess: true,
    req,
  });
  if (errors.length > 0) {
    throw new Error(errors[0].message);
  }
}

const WINE_RECORDS = ["wine-bottles", "wine-purchases", "wine-notes"] as const;

/** Permanent: the Wine with its Bottles, Wine purchases, and Wine notes. */
export async function deleteWine(req: PayloadRequest, wineId: number) {
  return write(req, async (active) => {
    const wine = await inHousehold(req, active, "wines", wineId);

    for (const collection of WINE_RECORDS) {
      await deleteAll(req, collection, { wine: { equals: wine.id } });
    }
    await deleteAll(req, "wines", { id: { equals: wine.id } });
    return true;
  });
}

/**
 * Two Wines turn out to be one: moves everything of `fromId` to `intoId`
 * and deletes `fromId`. The kept Wine keeps its own values; it takes the
 * other's label images and Wine judgment only where it has none.
 */
export async function mergeWines(req: PayloadRequest, fromId: number, intoId: number) {
  return write(req, async (active) => {
    const from = await inHousehold(req, active, "wines", fromId);
    const into = await inHousehold(req, active, "wines", intoId);

    if (from.id === into.id) {
      throw new Error(memberMessage("wine.mergeSame"));
    }
    for (const collection of WINE_RECORDS) {
      const { errors } = await req.payload.update({
        collection,
        where: { wine: { equals: from.id } },
        data: { wine: into.id },
        depth: 0,
        overrideAccess: true,
        req,
      });
      if (errors.length > 0) {
        throw new Error(errors[0].message);
      }
    }
    await req.payload.update({
      collection: "wines",
      id: into.id,
      data: {
        frontImage: into.frontImage ?? from.frontImage,
        backImage: into.backImage ?? from.backImage,
        judgment: into.judgment === "unrated" ? from.judgment : into.judgment,
      },
      depth: 0,
      overrideAccess: true,
      req,
    });
    await deleteAll(req, "wines", { id: { equals: from.id } });
    return true;
  });
}

export async function addWinePurchase(
  req: PayloadRequest,
  wineId: number,
  input: WinePurchaseInput,
) {
  return write(req, async (active) => {
    const wine = await inHousehold(req, active, "wines", wineId);
    await createPurchase(req, active, wine.id, input);
    return true;
  });
}

async function bottlesOfPurchase(req: PayloadRequest, purchaseId: number) {
  const { docs } = await req.payload.find({
    collection: "wine-bottles",
    where: { purchase: { equals: purchaseId } },
    sort: "id",
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  });
  return {
    inCellar: docs.filter((bottle) => !bottle.takenOutOn),
    takenOut: docs.filter((bottle) => bottle.takenOutOn),
  };
}

export async function updateWinePurchase(
  req: PayloadRequest,
  purchaseId: number,
  input: WinePurchaseInput,
) {
  return write(req, async (active) => {
    const purchase = await inHousehold(req, active, "wine-purchases", purchaseId);
    const data = await purchaseData(req, active, input);
    const { inCellar, takenOut } = await bottlesOfPurchase(req, purchase.id);

    if (data.count < takenOut.length) {
      throw new Error(memberMessage("wine.countBelowTaken", { taken: takenOut.length }));
    }

    await req.payload.update({
      collection: "wine-purchases",
      id: purchase.id,
      data,
      depth: 0,
      overrideAccess: true,
      req,
    });

    const wanted = data.count - takenOut.length;
    const surplus = inCellar.slice(wanted).map(({ id }) => id);
    if (surplus.length > 0) {
      await deleteAll(req, "wine-bottles", { id: { in: surplus } });
    }
    for (const bottle of inCellar.slice(0, wanted)) {
      if ((bottle.vintage ?? null) !== data.vintage) {
        await req.payload.update({
          collection: "wine-bottles",
          id: bottle.id,
          data: { vintage: data.vintage },
          depth: 0,
          overrideAccess: true,
          req,
        });
      }
    }
    await addBottles(
      req,
      active,
      { id: purchase.id, wine: Number(relationshipId(purchase.wine)), vintage: data.vintage },
      Math.max(0, wanted - inCellar.length),
    );
    return true;
  });
}

/** Deletes a Wine purchase and its Bottles that are still in the Cellar. */
export async function deleteWinePurchase(req: PayloadRequest, purchaseId: number) {
  return write(req, async (active) => {
    const purchase = await inHousehold(req, active, "wine-purchases", purchaseId);
    const { inCellar, takenOut } = await bottlesOfPurchase(req, purchase.id);

    if (inCellar.length > 0) {
      await deleteAll(req, "wine-bottles", { id: { in: inCellar.map(({ id }) => id) } });
    }
    for (const bottle of takenOut) {
      await req.payload.update({
        collection: "wine-bottles",
        id: bottle.id,
        data: { purchase: null },
        depth: 0,
        overrideAccess: true,
        req,
      });
    }
    await deleteAll(req, "wine-purchases", { id: { equals: purchase.id } });
    return true;
  });
}

/**
 * Takes one Bottle of the vintage out of the Cellar, the longest owned
 * first. Returns the Bottle's id, for `putBottleBack`.
 */
export async function takeOutBottle(
  req: PayloadRequest,
  wineId: number,
  vintage: number | null,
  takenOutOn: string = today(),
): Promise<number> {
  return write(req, async (active) => {
    const wine = await inHousehold(req, active, "wines", wineId);
    const { docs } = await req.payload.find({
      collection: "wine-bottles",
      where: {
        and: [
          { wine: { equals: wine.id } },
          { takenOutOn: { exists: false } },
          vintage === null ? { vintage: { exists: false } } : { vintage: { equals: vintage } },
        ],
      },
      sort: "id",
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    });

    if (!docs[0]) {
      throw new Error(memberMessage("wine.noBottleLeft"));
    }
    await req.payload.update({
      collection: "wine-bottles",
      id: docs[0].id,
      data: { takenOutOn: dateOf(takenOutOn) },
      depth: 0,
      overrideAccess: true,
      req,
    });
    return docs[0].id;
  });
}

/** Undoes `takeOutBottle`. A Bottle that is in the Cellar stays there. */
export async function putBottleBack(req: PayloadRequest, bottleId: number) {
  return write(req, async (active) => {
    const bottle = await inHousehold(req, active, "wine-bottles", bottleId);
    await req.payload.update({
      collection: "wine-bottles",
      id: bottle.id,
      data: { takenOutOn: null },
      depth: 0,
      overrideAccess: true,
      req,
    });
    return true;
  });
}

export async function addWineNote(req: PayloadRequest, wineId: number, input: WineNoteInput) {
  return write(req, async (active) => {
    const wine = await inHousehold(req, active, "wines", wineId);

    if (!text(input.text, WINE_LIMITS.note) && !text(input.place)) {
      throw new Error(memberMessage("wine.noteEmpty"));
    }
    await createNote(req, active, wine.id, input);
    return true;
  });
}

/** A Household member deletes only their own Wine notes. */
export async function deleteWineNote(req: PayloadRequest, noteId: number) {
  return write(req, async (active) => {
    const note = await inHousehold(req, active, "wine-notes", noteId);

    if (Number(relationshipId((note as WineNote).membership)) !== Number(active.membershipId)) {
      throw new Error(memberMessage("wine.noteNotYours"));
    }
    await deleteAll(req, "wine-notes", { id: { equals: note.id } });
    return true;
  });
}

/** Sets or clears the web link of a Shop. Only http and https links. */
export async function updateWineShop(req: PayloadRequest, id: number, link: string | null) {
  return write(req, async (active) => {
    const shop = await inHousehold(req, active, "wine-shops", id);
    const typed = text(link, WINE_LIMITS.url);
    let url: string | null = null;

    if (typed) {
      try {
        const parsed = new URL(/^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`);
        url = ["http:", "https:"].includes(parsed.protocol) ? parsed.toString() : null;
      } catch {
        url = null;
      }
      if (!url) {
        throw new Error(memberMessage("wine.linkInvalid"));
      }
    }
    await req.payload.update({
      collection: "wine-shops",
      id: shop.id,
      data: { url },
      depth: 0,
      overrideAccess: true,
      req,
    });
    return true;
  });
}
