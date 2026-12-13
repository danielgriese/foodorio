import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createVideoDownloader,
  downloadVideo,
  VIDEO_DOWNLOADER_LIMITS,
  videoDownloaderConfigFromEnv,
  videoDownloaderFromEnv,
  type VideoDownloaderConfig,
} from "../../src/media/video-downloader";

/**
 * The video download service, faked at the HTTP seam: a local server that
 * answers each POST /download with the next queued answer.
 */
type Answer = { status: number; body: string; contentType?: string };
const answers: Answer[] = [];
const requests: { method?: string; url?: string; auth?: string; body: string }[] = [];
let server: Server;
let serviceUrl: string;

function json(status: number, body: unknown): Answer {
  return { status, body: JSON.stringify(body), contentType: "application/json" };
}

beforeAll(async () => {
  server = createServer((req: IncomingMessage, res: ServerResponse) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      requests.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
      const answer = answers.shift() ?? json(500, { ok: false, code: "download_failed", message: "none queued" });
      res.writeHead(answer.status, { "Content-Type": answer.contentType ?? "text/html" });
      res.end(answer.body);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  serviceUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  answers.length = 0;
  requests.length = 0;
});

const gcs = {
  bucket: "foodorio",
  projectId: undefined,
  clientEmail: "storage@foodorio.iam.gserviceaccount.com",
  privateKey: "-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----",
};
const reel = "https://www.instagram.com/reel/DgdKs-tx2XO/";
const key = "videos/d54e52f3e5aca90546a45898c82afbf1.mp4";

function client(overrides: Parameters<typeof createVideoDownloader>[1] = {}) {
  const config: VideoDownloaderConfig = { serviceUrl, gcs };
  const log = vi.fn();
  const sleep = vi.fn(async () => {});
  const idToken = vi.fn(async () => "id-token-secret");
  return {
    downloader: createVideoDownloader(config, { log, sleep, idToken, ...overrides }),
    log,
    sleep,
    idToken,
  };
}

describe("video downloader client", () => {
  it("posts the page URL with an ID token for the service URL and returns the stored object", async () => {
    answers.push(
      json(200, {
        ok: true,
        key,
        bytes: 11_746_645,
        durationSeconds: 24.9,
        width: 720,
        height: 1280,
        hasAudio: true,
      }),
    );
    const { downloader, log, idToken } = client();

    await expect(downloader.downloadVideo(reel)).resolves.toEqual({
      ok: true,
      key,
      url: `https://storage.googleapis.com/foodorio/${key}`,
      bytes: 11_746_645,
      durationSeconds: 24.9,
      width: 720,
      height: 1280,
      hasAudio: true,
    });
    expect(idToken).toHaveBeenCalledWith(serviceUrl);
    expect(requests).toEqual([
      {
        method: "POST",
        url: "/download",
        auth: "Bearer id-token-secret",
        body: JSON.stringify({ url: reel }),
      },
    ]);
    // One log line per call, without the token.
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toMatch(/^\[video-downloader\] .*status=200 result=ok ms=\d+ bytes=11746645/);
    expect(log.mock.calls[0][0]).not.toContain("id-token-secret");
  });

  it.each([
    ["bad_request", 400],
    ["login_required", 403],
    ["not_found", 404],
    ["not_video", 422],
    ["too_large", 422],
    ["too_long", 422],
    ["download_failed", 502],
    ["storage_failed", 502],
  ] as const)("returns the service code %s", async (code, status) => {
    answers.push(json(status, { ok: false, code, message: `Service says ${code}.` }));
    const { downloader, log, sleep } = client();

    await expect(downloader.downloadVideo(reel)).resolves.toEqual({
      ok: false,
      code,
      message: `Service says ${code}.`,
      status,
    });
    expect(requests).toHaveLength(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(log.mock.calls[0][0]).toContain(`status=${status} result=${code}`);
  });

  it("tells Google's front end from the service by the body", async () => {
    answers.push(
      { status: 403, body: "<html>Forbidden</html>" },
      { status: 504, body: "upstream request timeout" },
      { status: 500, body: "<html>Server Error</html>" },
    );
    const { downloader } = client();

    await expect(downloader.downloadVideo(reel)).resolves.toMatchObject({ ok: false, code: "unauthorized", status: 403 });
    await expect(downloader.downloadVideo(reel)).resolves.toMatchObject({ ok: false, code: "timeout", status: 504 });
    await expect(downloader.downloadVideo(reel)).resolves.toMatchObject({ ok: false, code: "unavailable", status: 500 });
  });

  it("waits and asks once more when the one instance is busy", async () => {
    answers.push(
      { status: 429, body: "Rate exceeded." },
      json(200, { ok: true, key, bytes: 9_600_000, durationSeconds: 25.4, width: 720, height: 1280, hasAudio: true }),
    );
    const { downloader, sleep, log } = client();

    await expect(downloader.downloadVideo(reel)).resolves.toMatchObject({ ok: true, bytes: 9_600_000 });
    expect(sleep).toHaveBeenCalledWith(VIDEO_DOWNLOADER_LIMITS.busyWaitMs);
    expect(requests).toHaveLength(2);
    expect(log).toHaveBeenCalledTimes(2);

    answers.push({ status: 429, body: "" }, { status: 429, body: "" });
    await expect(downloader.downloadVideo(reel)).resolves.toMatchObject({ ok: false, code: "busy" });
    expect(requests).toHaveLength(4);
  });

  it("refuses an answer without a valid object key", async () => {
    answers.push(json(200, { ok: true, key: "media/other.jpg", bytes: 10 }));
    const { downloader } = client();

    await expect(downloader.downloadVideo(reel)).resolves.toMatchObject({ ok: false, code: "download_failed" });
  });

  it("stops at the client timeout, and reports a service that is down or a token that fails", async () => {
    const hanging = createVideoDownloader(
      { serviceUrl: "http://127.0.0.1:9", gcs },
      {
        log: () => {},
        idToken: async () => "t",
        fetch: (async (_url: string, init?: RequestInit) => {
          await new Promise((_, reject) =>
            init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)),
          );
          return new Response();
        }) as typeof fetch,
        limits: { ...VIDEO_DOWNLOADER_LIMITS, timeoutMs: 20 },
      },
    );
    await expect(hanging.downloadVideo(reel)).resolves.toMatchObject({ ok: false, code: "timeout" });

    const down = createVideoDownloader(
      { serviceUrl: "http://127.0.0.1:9", gcs },
      { log: () => {}, idToken: async () => "t" },
    );
    await expect(down.downloadVideo(reel)).resolves.toMatchObject({ ok: false, code: "unavailable" });

    const { downloader } = client({
      idToken: async () => {
        throw new Error("invalid_grant");
      },
    });
    await expect(downloader.downloadVideo(reel)).resolves.toMatchObject({ ok: false, code: "unauthorized" });
    expect(requests).toHaveLength(0);
  });
});

describe("video downloader configuration", () => {
  const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;
  const gcsEnv = {
    GCS_BUCKET: "foodorio",
    GCS_CLIENT_EMAIL: "storage@foodorio.iam.gserviceaccount.com",
    GCS_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n",
  };

  it("is off without VIDEO_DOWNLOADER_URL or without the GCS values", () => {
    expect(videoDownloaderConfigFromEnv(env(gcsEnv))).toBeNull();
    expect(videoDownloaderFromEnv(env(gcsEnv))).toBeNull();
    expect(
      videoDownloaderConfigFromEnv(env({ VIDEO_DOWNLOADER_URL: "https://dl.example.test" })),
    ).toBeNull();
  });

  it("uses the service URL without a trailing slash as the audience", () => {
    expect(
      videoDownloaderConfigFromEnv(env({ ...gcsEnv, VIDEO_DOWNLOADER_URL: " https://dl.example.test/ " })),
    ).toMatchObject({ serviceUrl: "https://dl.example.test", gcs: { bucket: "foodorio" } });
  });

  it("answers without a request when the feature is off", async () => {
    // vitest.config.ts blanks VIDEO_DOWNLOADER_URL for every test.
    await expect(downloadVideo(reel)).resolves.toMatchObject({ ok: false, code: "unavailable" });
    expect(requests).toHaveLength(0);
  });
});
