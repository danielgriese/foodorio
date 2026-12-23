import type { Payload, PayloadRequest } from "payload";

import { GRAPE_CATALOG_VERSION, type GrapeEntry, GRAPES } from "./grape-data";
import { normalizeWineText } from "./wine-model";

/** The Grape catalog as loaded for one operation. */
export type GrapeCatalog = {
  grapes: { id: number; key: string; name: string }[];
  /** The Grape that an approved name or Grape alias denotes. */
  byName: (written: string) => { id: number; key: string; name: string } | null;
  byKey: (key: string) => { id: number; key: string; name: string } | null;
};

export async function loadGrapeCatalog(
  payload: Payload,
  req?: PayloadRequest,
): Promise<GrapeCatalog> {
  const { docs } = await payload.find({
    collection: "grapes",
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  });
  const names = new Map<string, GrapeCatalog["grapes"][number]>();
  const keys = new Map<string, GrapeCatalog["grapes"][number]>();
  const grapes = docs.map(({ id, key, name }) => ({ id, key, name }));

  docs.forEach((doc, index) => {
    keys.set(doc.key, grapes[index]);
    for (const text of [doc.name, ...(doc.aliases ?? []).map((alias) => alias.text)]) {
      names.set(normalizeWineText(text), grapes[index]);
    }
  });

  return {
    grapes,
    byName: (written) => names.get(normalizeWineText(written)) ?? null,
    byKey: (key) => keys.get(key) ?? null,
  };
}

/**
 * Upserts the versioned seed by stable key. Only adds: new Grapes and new
 * Grape aliases. It never deletes, so operator additions survive.
 */
export async function syncGrapeCatalog(payload: Payload, entries: GrapeEntry[] = GRAPES) {
  const existing = await payload.find({
    collection: "grapes",
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  const byKey = new Map(existing.docs.map((doc) => [doc.key, doc]));
  const result = { version: GRAPE_CATALOG_VERSION, created: 0, updated: 0, unchanged: 0 };

  for (const { key, name, colour, vivc, aliases } of entries) {
    const found = byKey.get(key);

    if (!found) {
      await payload.create({
        collection: "grapes",
        data: { key, name, colour, vivc, aliases },
        depth: 0,
        overrideAccess: true,
      });
      result.created += 1;
      continue;
    }

    const known = new Set(
      [found.name, ...(found.aliases ?? []).map((alias) => alias.text)].map(normalizeWineText),
    );
    const missing = aliases.filter((alias) => !known.has(normalizeWineText(alias.text)));

    if (
      missing.length === 0 &&
      found.name === name &&
      found.colour === colour &&
      (found.vivc ?? null) === vivc
    ) {
      result.unchanged += 1;
      continue;
    }

    await payload.update({
      collection: "grapes",
      id: found.id,
      data: {
        name,
        colour,
        vivc,
        aliases: [
          ...(found.aliases ?? []).map(({ language, text }) => ({ language, text })),
          ...missing,
        ],
      },
      depth: 0,
      overrideAccess: true,
    });
    result.updated += 1;
  }

  return result;
}
