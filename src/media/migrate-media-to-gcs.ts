import type { Payload } from "payload";

/**
 * Copies every Media file (the original and its generated sizes) from the
 * earlier store to the Google Cloud Storage bucket. Safe to run again: a
 * file the bucket already holds is skipped. It never deletes or changes a
 * source file, and it changes no Media document (their URLs are
 * `/api/media/file/<name>` in every store).
 */
export type MediaMigrationSource = {
  name: string;
  /** The stored bytes, or null when the source does not hold the file. */
  read(filename: string): Promise<Buffer | null>;
};

export type MediaMigrationTarget = {
  exists(filename: string): Promise<boolean>;
  save(filename: string, data: Buffer, contentType: string): Promise<void>;
};

export type MediaMigrationSummary = {
  dryRun: boolean;
  documents: number;
  files: number;
  /** Copied now; in a dry run, the files a real run copies. */
  copied: number;
  alreadyInBucket: number;
  missingAtSource: string[];
  failed: string[];
};

type MediaFileRef = { filename: string; mimeType: string };

type MediaDoc = {
  filename?: string | null;
  mimeType?: string | null;
  sizes?: Record<string, { filename?: string | null; mimeType?: string | null } | undefined> | null;
};

/** The original and every generated size of one Media document. */
export function mediaFilesOf(doc: MediaDoc): MediaFileRef[] {
  const fallback = doc.mimeType ?? "application/octet-stream";
  const files: MediaFileRef[] = [];

  if (doc.filename) {
    files.push({ filename: doc.filename, mimeType: fallback });
  }

  for (const size of Object.values(doc.sizes ?? {})) {
    if (size?.filename && !files.some((file) => file.filename === size.filename)) {
      files.push({ filename: size.filename, mimeType: size.mimeType ?? fallback });
    }
  }

  return files;
}

export async function migrateMediaToGcs(
  payload: Payload,
  source: MediaMigrationSource,
  target: MediaMigrationTarget,
  { dryRun }: { dryRun: boolean },
): Promise<MediaMigrationSummary> {
  const summary: MediaMigrationSummary = {
    dryRun,
    documents: 0,
    files: 0,
    copied: 0,
    alreadyInBucket: 0,
    missingAtSource: [],
    failed: [],
  };

  for (let page = 1; ; page += 1) {
    const result = await payload.find({
      collection: "media",
      depth: 0,
      limit: 50,
      page,
      sort: "id",
      overrideAccess: true,
    });

    for (const doc of result.docs) {
      summary.documents += 1;

      for (const file of mediaFilesOf(doc)) {
        summary.files += 1;

        try {
          if (await target.exists(file.filename)) {
            summary.alreadyInBucket += 1;
            continue;
          }

          const data = await source.read(file.filename);

          if (!data) {
            summary.missingAtSource.push(file.filename);
            continue;
          }

          if (!dryRun) {
            await target.save(file.filename, data, file.mimeType);
          }
          summary.copied += 1;
        } catch {
          // The error text can hold request details; the file name is enough.
          summary.failed.push(file.filename);
        }
      }
    }

    if (!result.hasNextPage) {
      break;
    }
  }

  return summary;
}

/** The summary as plain lines: counts and file names, never a credential. */
export function formatMediaMigrationSummary(summary: MediaMigrationSummary, sourceName: string): string {
  const lines = [
    `Media copy to Google Cloud Storage${summary.dryRun ? " (dry run, nothing written)" : ""}`,
    `  source:            ${sourceName}`,
    `  Media documents:   ${summary.documents}`,
    `  files (with sizes): ${summary.files}`,
    `  ${summary.dryRun ? "to copy:          " : "copied:           "} ${summary.copied}`,
    `  already in bucket: ${summary.alreadyInBucket}`,
    `  missing at source: ${summary.missingAtSource.length}`,
    `  failed:            ${summary.failed.length}`,
    ...summary.missingAtSource.map((name) => `  missing: ${name}`),
    ...summary.failed.map((name) => `  failed:  ${name}`),
  ];
  const complete = summary.missingAtSource.length === 0 && summary.failed.length === 0;
  lines.push(
    summary.dryRun
      ? "RESULT: DRY RUN"
      : complete
        ? "RESULT: PASS (every Media file is in the bucket)"
        : "RESULT: INCOMPLETE (run it again; see the names above)",
  );
  return lines.join("\n");
}
