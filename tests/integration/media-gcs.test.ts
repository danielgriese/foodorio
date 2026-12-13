import { Readable } from "node:stream";

import type { Payload, PayloadRequest } from "payload";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import { gcsMediaAdapter, gcsMediaKey, type GcsMediaBucket } from "../../src/media/gcs-media-adapter";
import { mediaStorageFromEnv } from "../../src/media/media-storage";
import {
  formatMediaMigrationSummary,
  mediaFilesOf,
  migrateMediaToGcs,
} from "../../src/media/migrate-media-to-gcs";

await createPostgresTestDatabase("foodorio_media_gcs_test");
process.env.PAYLOAD_SECRET = "media-gcs-integration-test-secret";

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;
const gcsEnv = {
  GCS_BUCKET: "foodorio",
  GCS_PROJECT_ID: "foodorio-project",
  GCS_CLIENT_EMAIL: "storage@foodorio-project.iam.gserviceaccount.com",
  GCS_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n",
};
const gcsConfig = {
  bucket: "foodorio",
  projectId: "foodorio-project",
  clientEmail: gcsEnv.GCS_CLIENT_EMAIL,
  privateKey: "key",
};

type StoredObject = { data: Buffer; contentType: string };

/** An in-memory bucket with the part of the library interface Media uses. */
function fakeBucket(objects = new Map<string, StoredObject>()) {
  const notFound = () => Object.assign(new Error("No such object"), { code: 404 });
  const get = (name: string) => {
    const object = objects.get(name);
    if (!object) throw notFound();
    return object;
  };
  const bucket: GcsMediaBucket = {
    file: (name) => ({
      save: async (data, options) => {
        objects.set(name, { data, contentType: options.contentType });
      },
      delete: async () => {
        objects.delete(name);
      },
      exists: async () => [objects.has(name)],
      download: async () => [get(name).data],
      getMetadata: async () => {
        const object = get(name);
        return [{ size: object.data.length, contentType: object.contentType, etag: `etag-${name}` }];
      },
      createReadStream: ({ start = 0, end }) =>
        Readable.from([get(name).data.subarray(start, end === undefined ? undefined : end + 1)]),
    }),
  };
  return { bucket, objects };
}

const fileRequest = (headers: Record<string, string> = {}) =>
  ({
    headers: new Headers(headers),
    payload: { logger: { error: vi.fn() } },
  }) as unknown as PayloadRequest;

const fileArgs = (filename: string) =>
  ({ params: { collection: "media", filename } }) as Parameters<
    ReturnType<ReturnType<typeof gcsMediaAdapter>>["staticHandler"]
  >[1];

describe("test environment", () => {
  it("never selects the real bucket, whatever .env holds", () => {
    // vitest.config.ts blanks GCS_BUCKET; .env loading does not override it.
    expect(process.env.GCS_BUCKET).toBe("");
    expect(mediaStorageFromEnv().name).not.toBe("gcs");
  });
});

describe("media storage selection", () => {
  const blob = { BLOB_STORE_ID: "store_abc123" };

  it("prefers Google Cloud Storage, then Vercel Blob, then local disk", () => {
    expect(mediaStorageFromEnv(env({ ...gcsEnv })).name).toBe("gcs");
    expect(mediaStorageFromEnv(env(blob)).name).toBe("vercel-blob");
    expect(mediaStorageFromEnv(env({})).name).toBe("local");
  });

  it("keeps Vercel Blob as the fallback store when both are configured", () => {
    const choice = mediaStorageFromEnv(env({ ...gcsEnv, ...blob }));
    expect(choice).toMatchObject({ name: "gcs", gcs: { bucket: "foodorio" } });
    expect(choice.name === "gcs" && choice.blob?.baseUrl).toBe(
      "https://abc123.public.blob.vercel-storage.com",
    );
  });

  it("stays on Vercel Blob while a GCS value is missing", () => {
    expect(mediaStorageFromEnv(env({ GCS_BUCKET: "foodorio", ...blob })).name).toBe("vercel-blob");
  });
});

describe("GCS media adapter", () => {
  const adapterFor = (options: Parameters<typeof gcsMediaAdapter>[1]) =>
    gcsMediaAdapter(gcsConfig, options)({} as never);

  it("stores a file under media/ and deletes it again", async () => {
    const { bucket, objects } = fakeBucket();
    const adapter = adapterFor({ bucketFor: async () => bucket });

    await adapter.handleUpload({
      data: {},
      file: { filename: "soup.jpg", buffer: Buffer.from("jpeg-bytes"), mimeType: "image/jpeg" },
    } as never);

    expect(gcsMediaKey("soup.jpg")).toBe("media/soup.jpg");
    expect(objects.get("media/soup.jpg")).toEqual({
      data: Buffer.from("jpeg-bytes"),
      contentType: "image/jpeg",
    });

    await adapter.handleDelete({ filename: "soup.jpg" } as never);
    expect(objects.size).toBe(0);
  });

  it("serves a stored file, a byte range of it, and 304 for a known ETag", async () => {
    const { bucket } = fakeBucket(
      new Map([["media/soup.jpg", { data: Buffer.from("0123456789"), contentType: "image/jpeg" }]]),
    );
    const adapter = adapterFor({ bucketFor: async () => bucket });

    const full = await adapter.staticHandler(fileRequest(), fileArgs("soup.jpg"));
    expect(full.status).toBe(200);
    expect(full.headers.get("content-type")).toBe("image/jpeg");
    expect(await full.text()).toBe("0123456789");

    const part = await adapter.staticHandler(fileRequest({ range: "bytes=2-5" }), fileArgs("soup.jpg"));
    expect(part.status).toBe(206);
    expect(await part.text()).toBe("2345");

    const cached = await adapter.staticHandler(
      fileRequest({ "if-none-match": "etag-media/soup.jpg" }),
      fileArgs("soup.jpg"),
    );
    expect(cached.status).toBe(304);
  });

  it("reads a file the bucket does not hold from the fallback store", async () => {
    const { bucket } = fakeBucket();
    const fallback = vi.fn(async () => new Response("from-blob"));
    const adapter = adapterFor({ bucketFor: async () => bucket, fallback });

    const response = await adapter.staticHandler(fileRequest(), fileArgs("old.jpg"));
    expect(await response.text()).toBe("from-blob");
    expect(fallback).toHaveBeenCalledOnce();
  });

  it("answers 404 without a fallback store, and 500 for another error", async () => {
    const { bucket } = fakeBucket();
    const missing = await adapterFor({ bucketFor: async () => bucket }).staticHandler(
      fileRequest(),
      fileArgs("old.jpg"),
    );
    expect(missing.status).toBe(404);

    const broken = await adapterFor({
      bucketFor: async () => {
        throw new Error("no network");
      },
      fallback: async () => new Response("from-blob"),
    }).staticHandler(fileRequest(), fileArgs("old.jpg"));
    expect(broken.status).toBe(500);
  });
});

describe("media copy to Google Cloud Storage", () => {
  let payload: Payload;
  const source = new Map<string, Buffer>();
  const sourceReads: string[] = [];
  const reader = {
    name: "fake Blob",
    read: async (filename: string) => {
      sourceReads.push(filename);
      return source.get(filename) ?? null;
    },
  };
  const targetOf = (objects: Map<string, StoredObject>) => ({
    exists: async (filename: string) => objects.has(filename),
    save: async (filename: string, data: Buffer, contentType: string) => {
      objects.set(filename, { data, contentType });
    },
  });
  let expectedFiles: string[] = [];

  beforeAll(async () => {
    const [{ default: config }, { getPayload }] = await Promise.all([
      import("../../src/payload.config"),
      import("payload"),
    ]);
    payload = await getPayload({ config });

    for (const [name, width] of [["gcs-copy-wide.jpg", 1600], ["gcs-copy-small.jpg", 40]] as const) {
      const data = await sharp({
        create: { width, height: 30, channels: 3, background: "#c33" },
      })
        .jpeg()
        .toBuffer();
      const doc = await payload.create({
        collection: "media",
        data: { alt: name },
        file: { data, mimetype: "image/jpeg", name, size: data.length },
        overrideAccess: true,
      });
      for (const file of mediaFilesOf(doc)) {
        source.set(file.filename, Buffer.from(`bytes of ${file.filename}`));
        expectedFiles.push(file.filename);
      }
    }
    expectedFiles = [...new Set(expectedFiles)].sort();
  });

  afterAll(async () => {
    // Removes the test images from media/ on local disk too.
    await payload?.delete({ collection: "media", where: { id: { exists: true } }, overrideAccess: true });
    await payload?.destroy();
  });

  it("lists the original and the generated sizes of a Media document", () => {
    // The wide image has an original and two sizes; the small one is never enlarged.
    expect(expectedFiles.length).toBeGreaterThanOrEqual(4);
    expect(expectedFiles.some((name) => /gcs-copy-wide(-\d+)?-640x\d+\.jpg$/.test(name))).toBe(true);
  });

  it("writes nothing in a dry run and reports what a real run copies", async () => {
    const objects = new Map<string, StoredObject>();
    const summary = await migrateMediaToGcs(payload, reader, targetOf(objects), { dryRun: true });

    expect(objects.size).toBe(0);
    expect(summary).toMatchObject({
      dryRun: true,
      documents: 2,
      files: expectedFiles.length,
      copied: expectedFiles.length,
      alreadyInBucket: 0,
      missingAtSource: [],
      failed: [],
    });
    expect(formatMediaMigrationSummary(summary, reader.name)).toContain("RESULT: DRY RUN");
  });

  it("copies every file once, and a second run copies nothing", async () => {
    const objects = new Map<string, StoredObject>();
    const sourceBefore = new Map(source);

    const first = await migrateMediaToGcs(payload, reader, targetOf(objects), { dryRun: false });
    expect(first.copied).toBe(expectedFiles.length);
    expect([...objects.keys()].sort()).toEqual(expectedFiles);
    expect(objects.get(expectedFiles[0])).toEqual({
      data: Buffer.from(`bytes of ${expectedFiles[0]}`),
      contentType: "image/jpeg",
    });
    expect(formatMediaMigrationSummary(first, reader.name)).toContain("RESULT: PASS");

    sourceReads.length = 0;
    const second = await migrateMediaToGcs(payload, reader, targetOf(objects), { dryRun: false });
    expect(second).toMatchObject({ copied: 0, alreadyInBucket: expectedFiles.length });
    expect(sourceReads).toEqual([]);
    // The source is only read, never changed.
    expect(source).toEqual(sourceBefore);
  });

  it("reports a file the source does not hold, copies the rest, and finishes on a later run", async () => {
    const objects = new Map<string, StoredObject>();
    const [lost, ...rest] = expectedFiles;
    const lostBytes = source.get(lost)!;
    source.delete(lost);

    const first = await migrateMediaToGcs(payload, reader, targetOf(objects), { dryRun: false });
    expect(first.missingAtSource).toEqual([lost]);
    expect(first.copied).toBe(rest.length);
    const text = formatMediaMigrationSummary(first, reader.name);
    expect(text).toContain(`missing: ${lost}`);
    expect(text).toContain("RESULT: INCOMPLETE");

    source.set(lost, lostBytes);
    const second = await migrateMediaToGcs(payload, reader, targetOf(objects), { dryRun: false });
    expect(second).toMatchObject({ copied: 1, alreadyInBucket: rest.length, missingAtSource: [] });
  });

  it("counts a failed write and keeps going", async () => {
    const objects = new Map<string, StoredObject>();
    const target = targetOf(objects);
    const failing = {
      ...target,
      save: async (filename: string, data: Buffer, contentType: string) => {
        if (filename === expectedFiles[0]) throw new Error("quota");
        await target.save(filename, data, contentType);
      },
    };

    const summary = await migrateMediaToGcs(payload, reader, failing, { dryRun: false });
    expect(summary.failed).toEqual([expectedFiles[0]]);
    expect(summary.copied).toBe(expectedFiles.length - 1);
  });
});
