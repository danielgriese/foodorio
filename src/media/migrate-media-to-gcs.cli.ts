/**
 * Copies every Media file to the Google Cloud Storage bucket.
 *
 *   npm run media:migrate-to-gcs -- --dry-run   # counts only, writes nothing
 *   npm run media:migrate-to-gcs                # copies the missing files
 *
 * Needs the GCS_* values and the database. The source is Vercel Blob when
 * its env is set (BLOB_STORE_ID is enough: the store is public to read),
 * otherwise local disk under media/. Never deletes a source file.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

import config from "@payload-config";
import { getPayload } from "payload";

import { gcsMediaBucket, gcsMediaKey, saveGcsMedia } from "./gcs-media-adapter";
import { mediaStorageFromEnv, readBlobMedia } from "./media-storage";
import {
  formatMediaMigrationSummary,
  migrateMediaToGcs,
  type MediaMigrationSource,
} from "./migrate-media-to-gcs";

const dryRun = process.argv.includes("--dry-run");
const storage = mediaStorageFromEnv();

if (storage.name !== "gcs") {
  process.stdout.write("GCS_BUCKET, GCS_CLIENT_EMAIL and GCS_PRIVATE_KEY are not all set: nothing to do.\n");
  process.exit(0);
}

const { blob } = storage;
const source: MediaMigrationSource = blob
  ? { name: "Vercel Blob", read: (filename) => readBlobMedia(blob, filename) }
  : {
      name: "local disk (media/)",
      read: async (filename) => {
        try {
          return await readFile(path.resolve(process.cwd(), "media", path.basename(filename)));
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            return null;
          }
          throw error;
        }
      },
    };

const bucket = await gcsMediaBucket(storage.gcs);
const payload = await getPayload({ config });
let complete = false;

try {
  const summary = await migrateMediaToGcs(
    payload,
    source,
    {
      exists: async (filename) => (await bucket.file(gcsMediaKey(filename)).exists())[0],
      save: (filename, data, contentType) => saveGcsMedia(bucket, filename, data, contentType),
    },
    { dryRun },
  );
  process.stdout.write(`${formatMediaMigrationSummary(summary, source.name)}\n`);
  complete = summary.missingAtSource.length === 0 && summary.failed.length === 0;
} finally {
  await payload.destroy();
}

process.exit(complete ? 0 : 1);
