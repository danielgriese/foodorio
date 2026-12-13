import { mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { parseRange, serveLocalVideo } from "../../src/media/local-video-file";
import {
  blobVideoStorage,
  gcsConfigFromEnv,
  gcsVideoStorage,
  localVideoStorage,
  newVideoKey,
  videoStorageFromEnv,
  type GcsBucketLike,
} from "../../src/media/video-storage";
import { fetchPublicStream } from "../../src/sources/public-fetch";

const streamOf = (text: string) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;

describe("video storage selection", () => {
  const gcs = {
    GCS_BUCKET: "foodorio-videos",
    GCS_PROJECT_ID: "foodorio",
    GCS_CLIENT_EMAIL: "videos@foodorio.iam.gserviceaccount.com",
    GCS_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n",
  };
  const blob = { BLOB_STORE_ID: "store_abc123" };

  it("prefers Google Cloud Storage, then Vercel Blob, then local disk outside Vercel", () => {
    expect(videoStorageFromEnv(env({ ...gcs, ...blob }))?.name).toBe("gcs");
    expect(videoStorageFromEnv(env({ ...blob, VERCEL: "1" }))?.name).toBe("vercel-blob");
    expect(videoStorageFromEnv({} as NodeJS.ProcessEnv)?.name).toBe("local");
    expect(videoStorageFromEnv(env({ VERCEL: "1" }))).toBeNull();
  });

  it("needs the bucket and both credentials for GCS, and unescapes the key", () => {
    expect(gcsConfigFromEnv(env({ GCS_BUCKET: "b" }))).toBeNull();
    expect(
      videoStorageFromEnv(env({ GCS_BUCKET: "b", ...blob }))?.name,
    ).toBe("vercel-blob");
    expect(gcsConfigFromEnv(env(gcs))).toEqual({
      bucket: "foodorio-videos",
      projectId: "foodorio",
      clientEmail: "videos@foodorio.iam.gserviceaccount.com",
      privateKey: "-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----",
    });
  });

  it("names objects with 128 random bits", () => {
    const keys = new Set(Array.from({ length: 50 }, newVideoKey));
    expect(keys.size).toBe(50);
    for (const key of keys) expect(key).toMatch(/^videos\/[a-f0-9]{32}\.mp4$/);
  });
});

describe("Google Cloud Storage adapter (library interface only)", () => {
  it("streams with a resumable upload, immutable caching, and no object ACL", async () => {
    const chunks: string[] = [];
    const createWriteStream = vi.fn(
      () =>
        new Writable({
          write(chunk, _encoding, done) {
            chunks.push(String(chunk));
            done();
          },
        }),
    );
    const remove = vi.fn(async () => undefined);
    const file = vi.fn(() => ({ createWriteStream, delete: remove }));
    const storage = gcsVideoStorage(
      { bucket: "foodorio-videos", projectId: "p", clientEmail: "e", privateKey: "k" },
      async () => ({ file }) as unknown as GcsBucketLike,
    );

    const stored = await storage.putVideo("videos/0123456789abcdef0123456789abcdef.mp4", streamOf("mp4"), {
      contentType: "video/mp4",
      size: 3,
    });

    expect(stored).toEqual({
      url: "https://storage.googleapis.com/foodorio-videos/videos/0123456789abcdef0123456789abcdef.mp4",
      key: "videos/0123456789abcdef0123456789abcdef.mp4",
    });
    expect(createWriteStream).toHaveBeenCalledWith({
      resumable: true,
      contentType: "video/mp4",
      metadata: { cacheControl: "public, max-age=31536000, immutable", contentType: "video/mp4" },
    });
    expect(chunks.join("")).toBe("mp4");

    await storage.deleteVideo(stored.key);
    expect(remove).toHaveBeenCalledWith({ ignoreNotFound: true });
  });
});

describe("Vercel Blob adapter (library interface only)", () => {
  it("puts the stream publicly with a random suffix and deletes by pathname", async () => {
    const put = vi.fn(async (pathname: string) => ({
      url: `https://abc.public.blob.vercel-storage.com/${pathname.replace(".mp4", "-XYZ.mp4")}`,
      pathname: pathname.replace(".mp4", "-XYZ.mp4"),
    }));
    const del = vi.fn(async () => undefined);
    const storage = blobVideoStorage(
      { baseUrl: "https://abc.public.blob.vercel-storage.com", auth: { storeId: "abc" } },
      { put, del } as never,
    );
    const body = streamOf("mp4");

    const stored = await storage.putVideo("videos/aa.mp4", body, { contentType: "video/mp4", size: 3 });

    expect(put).toHaveBeenCalledWith("videos/aa.mp4", body, {
      storeId: "abc",
      access: "public",
      addRandomSuffix: true,
      cacheControlMaxAge: 31536000,
      contentType: "video/mp4",
    });
    expect(stored.key).toBe("videos/aa-XYZ.mp4");
    await storage.deleteVideo(stored.key);
    expect(del).toHaveBeenCalledWith("videos/aa-XYZ.mp4", { storeId: "abc" });
  });
});

describe("local video storage and its Range route", () => {
  let dir: string;
  const key = "videos/00112233445566778899aabbccddeeff.mp4";
  const name = path.basename(key);
  const bytes = Buffer.from(Array.from({ length: 4096 }, (_, index) => index % 251));

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "foodorio-videos-"));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const get = (headers: Record<string, string> = {}, method = "GET") =>
    serveLocalVideo(new Request(`http://localhost/videos/${name}`, { method, headers }), name, dir);

  it("writes the stream to disk and serves it whole", async () => {
    const storage = localVideoStorage(dir);
    const stored = await storage.putVideo(
      key,
      new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(bytes));
          controller.close();
        },
      }),
      { contentType: "video/mp4", size: bytes.length },
    );
    expect(stored).toEqual({ url: `/videos/${name}`, key });

    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("content-type")).toBe("video/mp4");
    expect(Buffer.from(await response.arrayBuffer()).equals(bytes)).toBe(true);
  });

  it("answers byte ranges with 206", async () => {
    const first = await get({ range: "bytes=0-1023" });
    expect(first.status).toBe(206);
    expect(first.headers.get("content-range")).toBe("bytes 0-1023/4096");
    expect(first.headers.get("content-length")).toBe("1024");
    expect(Buffer.from(await first.arrayBuffer()).equals(bytes.subarray(0, 1024))).toBe(true);

    const open = await get({ range: "bytes=4000-" });
    expect(open.headers.get("content-range")).toBe("bytes 4000-4095/4096");
    expect((await open.arrayBuffer()).byteLength).toBe(96);

    const suffix = await get({ range: "bytes=-10" });
    expect(suffix.headers.get("content-range")).toBe("bytes 4086-4095/4096");

    const head = await get({ range: "bytes=0-1" }, "HEAD");
    expect(head.status).toBe(206);
    expect(head.headers.get("content-length")).toBe("2");
  });

  it("refuses an unsatisfiable range and unknown names", async () => {
    const outside = await get({ range: "bytes=5000-6000" });
    expect(outside.status).toBe(416);
    expect(outside.headers.get("content-range")).toBe("bytes */4096");
    expect(parseRange("bytes=0-1,5-6", 10)).toBeNull();

    const traversal = await serveLocalVideo(new Request("http://localhost/videos/x"), "../../.env", dir);
    expect(traversal.status).toBe(404);
    const missing = await serveLocalVideo(
      new Request("http://localhost/videos/x"),
      "ffffffffffffffffffffffffffffffff.mp4",
      dir,
    );
    expect(missing.status).toBe(404);
  });

  it("deletes the file", async () => {
    await localVideoStorage(dir).deleteVideo(key);
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("fetchPublicStream", () => {
  let server: Server;
  let origin: string;

  beforeAll(async () => {
    process.env.SOURCE_PROCESSING_ALLOW_PRIVATE_HOSTS = "true";
    server = createServer((request, response) => {
      if (request.url === "/redirect") {
        response.writeHead(302, { location: "/video.mp4" }).end();
        return;
      }
      if (request.headers["user-agent"] !== "Mozilla/5.0 (compatible; RecipeCapture/1.0)") {
        response.writeHead(403).end();
        return;
      }
      response.writeHead(200, { "content-type": "video/mp4", "content-length": "300000" });
      response.end(Buffer.alloc(300_000, 1));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    delete process.env.SOURCE_PROCESSING_ALLOW_PRIVATE_HOSTS;
    await new Promise((resolve) => server.close(resolve));
  });

  it("streams the body with the honest User-Agent, after redirects", async () => {
    const result = await fetchPublicStream(`${origin}/redirect`, {
      accept: "video/mp4",
      maxBytes: 1_000_000,
    });
    expect(result).toMatchObject({ contentType: "video/mp4", contentLength: 300_000 });
    expect(result.finalUrl).toBe(`${origin}/video.mp4`);
    expect((await new Response(result.body).arrayBuffer()).byteLength).toBe(300_000);
  });

  it("fails past the size cap", async () => {
    const result = await fetchPublicStream(`${origin}/video.mp4`, {
      accept: "video/mp4",
      maxBytes: 100_000,
    }).catch((error: Error) => error);
    const failed =
      result instanceof Error
        ? result
        : await new Response(result.body).arrayBuffer().catch((error: Error) => error);
    expect(failed).toBeInstanceOf(Error);
  });
});
