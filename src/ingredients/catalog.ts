import type { Payload, PayloadRequest } from "payload";

import { CATALOG, CATALOG_VERSION, type CatalogEntry } from "./catalog-data";
import {
  buildIngredientIndex,
  type IngredientId,
  type IngredientIndex,
  normalizeIngredientText,
} from "./ingredient-mapping";

export type CatalogIngredient = {
  id: IngredientId;
  key: string;
  labelDe: string;
  labelEn: string;
  category: string;
  /** Labels and approved aliases, for search. */
  names: string[];
};

/** The Ingredient catalog as loaded from the database for one operation. */
export type IngredientCatalog = {
  /** Mapping index over labels and approved aliases (merged ones redirect). */
  index: IngredientIndex;
  /** Live (not merged) Ingredients by id. */
  byId: Map<string, CatalogIngredient>;
  /** Follows `mergedInto` redirects; null when the id is unknown. */
  resolve: (id: IngredientId) => IngredientId | null;
};

type StoredIngredient = {
  id: IngredientId;
  key: string;
  labelDe: string;
  labelEn: string;
  category: string;
  aliases?: { text: string }[] | null;
  mergedInto?: IngredientId | { id: IngredientId } | null;
};

const idOf = (value: IngredientId | { id: IngredientId }): IngredientId =>
  typeof value === "object" ? value.id : value;

/**
 * Italian names by Ingredient key, from the seed file. The alias rows hold
 * German and English only (their `language` field has no Italian value
 * yet), so Italian names join the index here, at load time.
 */
const ITALIAN_BY_KEY = new Map(CATALOG.map((entry) => [entry.key, entry.it]));

const namesOf = (doc: StoredIngredient): string[] => [
  doc.labelDe,
  doc.labelEn,
  ...(doc.aliases ?? []).map((alias) => alias.text),
  ...(ITALIAN_BY_KEY.get(doc.key) ?? []),
];

export async function loadIngredientCatalog(
  payload: Payload,
  req?: PayloadRequest,
): Promise<IngredientCatalog> {
  const { docs } = await payload.find({
    collection: "ingredients",
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  });
  const stored = docs as unknown as StoredIngredient[];
  const redirects = new Map<string, IngredientId>();
  const all = new Map<string, StoredIngredient>();

  for (const doc of stored) {
    all.set(String(doc.id), doc);

    if (doc.mergedInto) {
      redirects.set(String(doc.id), idOf(doc.mergedInto));
    }
  }

  const resolve = (id: IngredientId): IngredientId | null => {
    let current = id;

    for (let hops = 0; hops < 10; hops += 1) {
      const next = redirects.get(String(current));

      if (next === undefined) {
        return all.has(String(current)) ? current : null;
      }

      current = next;
    }

    return null;
  };
  const byId = new Map<string, CatalogIngredient>();

  for (const doc of stored) {
    if (!doc.mergedInto) {
      byId.set(String(doc.id), {
        id: doc.id,
        key: doc.key,
        labelDe: doc.labelDe,
        labelEn: doc.labelEn,
        category: doc.category,
        names: namesOf(doc),
      });
    }
  }

  const index = buildIngredientIndex(
    stored.flatMap((doc) => {
      const target = resolve(doc.id);

      return target === null
        ? []
        : [
            {
              id: target,
              names: namesOf(doc),
            },
          ];
    }),
  );

  return { index, byId, resolve };
}

export type CatalogSyncResult = {
  version: number;
  created: number;
  updated: number;
  unchanged: number;
  aliasesAdded: number;
};

function aliasesFor(entry: CatalogEntry) {
  const seen = new Set([
    normalizeIngredientText(entry.de[0]),
    normalizeIngredientText(entry.en[0]),
  ]);
  const aliases: { language: "de" | "en"; text: string }[] = [];

  for (const [language, names] of [
    ["de", entry.de],
    ["en", entry.en],
  ] as const) {
    for (const text of names) {
      const normalized = normalizeIngredientText(text);

      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        aliases.push({ language, text });
      }
    }
  }

  return aliases;
}

/**
 * Upserts the versioned seed by stable key. Only adds: new Ingredients and
 * new aliases. It never deletes an Ingredient, alias, or external reference,
 * so operator additions in Payload admin survive. Labels and category follow
 * the data file. Safe to re-run.
 */
export async function syncIngredientCatalog(
  payload: Payload,
  entries: CatalogEntry[] = CATALOG,
): Promise<CatalogSyncResult> {
  const existing = await payload.find({
    collection: "ingredients",
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  const byKey = new Map(existing.docs.map((doc) => [doc.key, doc]));
  const result: CatalogSyncResult = {
    version: CATALOG_VERSION,
    created: 0,
    updated: 0,
    unchanged: 0,
    aliasesAdded: 0,
  };

  for (const entry of entries) {
    const aliases = aliasesFor(entry);
    const found = byKey.get(entry.key);

    if (!found) {
      await payload.create({
        collection: "ingredients",
        data: {
          key: entry.key,
          labelDe: entry.de[0],
          labelEn: entry.en[0],
          category: entry.category,
          aliases,
        },
        depth: 0,
        overrideAccess: true,
      });
      result.created += 1;
      result.aliasesAdded += aliases.length;
      continue;
    }

    const known = new Set(
      [
        found.labelDe,
        found.labelEn,
        ...(found.aliases ?? []).map((alias) => alias.text),
      ].map(normalizeIngredientText),
    );
    const missing = aliases.filter(
      (alias) => !known.has(normalizeIngredientText(alias.text)),
    );
    const changed =
      found.labelDe !== entry.de[0] ||
      found.labelEn !== entry.en[0] ||
      found.category !== entry.category;

    if (!changed && missing.length === 0) {
      result.unchanged += 1;
      continue;
    }

    await payload.update({
      collection: "ingredients",
      id: found.id,
      data: {
        labelDe: entry.de[0],
        labelEn: entry.en[0],
        category: entry.category,
        aliases: [
          ...(found.aliases ?? []).map(({ language, text }) => ({
            language,
            text,
          })),
          ...missing,
        ],
      },
      depth: 0,
      overrideAccess: true,
    });
    result.updated += 1;
    result.aliasesAdded += missing.length;
  }

  return result;
}
