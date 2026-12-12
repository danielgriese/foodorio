import type { Adapter } from "@payloadcms/plugin-cloud-storage/types";
import { getFileKey } from "@payloadcms/plugin-cloud-storage/utilities";
import { BlobNotFoundError, del, head, put } from "@vercel/blob";

/**
 * Vercel Blob credentials. A store connected in the Vercel dashboard gives
 * the project `BLOB_STORE_ID`; `@vercel/blob` pairs it with the Vercel OIDC
 * token (the `x-vercel-oidc-token` request header on Vercel, or
 * `VERCEL_OIDC_TOKEN` from `vercel env pull` locally). A classic
 * `BLOB_READ_WRITE_TOKEN` still works where no store id is set.
 */
export type BlobStore = {
  /** Public base URL of the store, e.g. https://<id>.public.blob.vercel-storage.com */
  baseUrl: string;
  /** Options spread into every `@vercel/blob` call. */
  auth: { storeId: string } | { token: string };
};

const CACHE_MAX_AGE = 60 * 60 * 24 * 365;

export function blobStoreFromEnv(env: NodeJS.ProcessEnv = process.env): BlobStore | null {
  const storeIdEnv = env.BLOB_STORE_ID?.trim();
  const token = env.BLOB_READ_WRITE_TOKEN?.trim();
  let storeId: string;
  let auth: BlobStore["auth"];

  // Same precedence as @vercel/blob: OIDC + store id before the static token.
  if (storeIdEnv) {
    storeId = storeIdEnv.replace(/^store_/, "");
    auth = { storeId };
  } else if (token) {
    const fromToken = token.match(/^vercel_blob_rw_([a-z\d]+)_[a-z\d]+$/i)?.[1];
    if (!fromToken) {
      throw new Error("BLOB_READ_WRITE_TOKEN has an unexpected format.");
    }
    storeId = fromToken;
    auth = { token };
  } else {
    return null;
  }

  const override = env.STORAGE_VERCEL_BLOB_BASE_URL?.replace(/\/$/, "");
  return {
    baseUrl: override || `https://${storeId.toLowerCase()}.public.blob.vercel-storage.com`,
    auth,
  };
}

/** Public URL of a stored file; mirrors the official Payload plugin's URLs. */
export function blobFileUrl(store: BlobStore, filename: string, prefix = ""): string {
  const { fileKey } = getFileKey({ collectionPrefix: "", docPrefix: prefix, filename });
  const parts = fileKey.split("/");
  const name = encodeURIComponent(parts.pop() ?? "");
  return `${store.baseUrl}/${[...parts, name].join("/")}`;
}

/**
 * Payload cloud-storage adapter for a public Vercel Blob store. Files keep
 * their Payload filename as the blob pathname, and Payload serves them at
 * `/api/media/file/<name>` through `staticHandler`.
 */
export function vercelBlobAdapter(store: BlobStore): Adapter {
  return () => ({
    name: "vercel-blob",
    generateURL: ({ filename, prefix }) => blobFileUrl(store, filename, prefix),
    handleUpload: async ({ data, file }) => {
      const { fileKey } = getFileKey({
        collectionPrefix: "",
        docPrefix: data?.prefix,
        filename: file.filename,
      });
      await put(fileKey, file.buffer, {
        ...store.auth,
        access: "public",
        addRandomSuffix: false,
        // Payload owns the filename space; a leftover blob from a rolled-back
        // write must not block a later upload with the same name.
        allowOverwrite: true,
        cacheControlMaxAge: CACHE_MAX_AGE,
        contentType: file.mimeType,
      });
      return data;
    },
    handleDelete: async ({ doc, filename }) => {
      await del(blobFileUrl(store, filename, doc.prefix), store.auth);
    },
    staticHandler: async (req, { params: { filename, prefix } }) => {
      try {
        const url = blobFileUrl(store, filename, prefix);
        const meta = await head(url, store.auth);
        const uploadedAt = meta.uploadedAt.toISOString();
        const etag = `"${meta.pathname}-${uploadedAt}"`;
        const headers = new Headers({
          "Cache-Control": `public, max-age=${CACHE_MAX_AGE}`,
          "Content-Disposition": meta.contentDisposition,
          "Content-Type": meta.contentType,
          ETag: etag,
          "Last-Modified": uploadedAt,
        });

        if (meta.contentType === "image/svg+xml") {
          headers.set("Content-Security-Policy", "script-src 'none'");
        }

        if (req.headers.get("if-none-match") === etag) {
          return new Response(null, { headers, status: 304 });
        }

        const response = await fetch(`${url}?${encodeURIComponent(uploadedAt)}`, {
          headers: { "Cache-Control": "no-cache" },
        });

        if (!response.ok || !response.body) {
          return new Response(null, { status: 502 });
        }

        headers.set("Content-Length", String(meta.size));
        return new Response(response.body, { headers, status: 200 });
      } catch (error) {
        if (error instanceof BlobNotFoundError) {
          return new Response(null, { status: 404 });
        }
        req.payload.logger.error({ err: error, msg: "Could not read a Media file from Vercel Blob." });
        return new Response("Internal Server Error", { status: 500 });
      }
    },
  });
}
