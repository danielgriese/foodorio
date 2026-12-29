import { readFile } from "node:fs/promises";
import path from "node:path";

import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  completeDraftExtraction,
  configureCaptureExtraction,
  confirmCapture,
  deleteCapture,
  submitCapture,
} from "../../src/capture/capture-drafts";
import { extractRecipe, type RecipeExtraction } from "../../src/extraction";
import {
  instagramAdapter,
  instagramPlayback,
  instagramVideoCandidate,
} from "../../src/extraction/adapters/instagram";
import { extractWithModel } from "../../src/extraction/llm";
import {
  createVideoDownloader,
  type VideoDownloader,
} from "../../src/media/video-downloader";
import type { VideoStorage } from "../../src/media/video-storage";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { fetchPublic, fetchPublicStream } from "../../src/sources/public-fetch";
import {
  checkInstagramPlayback,
  fetchRecipeVideo,
  needsVideoDownloader,
  NO_VIDEO_MESSAGE,
  recordCapturePlayback,
  storeCaptureVideo,
  VIDEO_LIMITS,
  type VideoDeps,
} from "../../src/sources/source-video";

vi.mock("../../src/extraction/llm", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/extraction/llm")>()),
  extractWithModel: vi.fn(),
}));
vi.mock("../../src/sources/public-fetch", () => ({
  fetchPublic: vi.fn(),
  fetchPublicStream: vi.fn(),
}));
vi.mock("../../src/extraction", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/extraction")>()),
  extractRecipe: vi.fn(),
}));

/** In-memory video storage: what the step put, and what it deleted. */
function memoryStorage() {
  const objects = new Map<string, number>();
  const deleted: string[] = [];
  const storage: VideoStorage = {
    name: "local",
    async putVideo(key, body) {
      let bytes = 0;
      const reader = body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
      }
      objects.set(key, bytes);
      return { url: `https://videos.test/${key}`, key };
    },
    async deleteVideo(key) {
      deleted.push(key);
      objects.delete(key);
    },
  };
  return { storage, objects, deleted };
}

/** Bytes that start like an MP4 (`ftyp` box at byte 4). */
function mp4Bytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set([0, 0, 0, 0x20, ...new TextEncoder().encode("ftypisom")]);
  return bytes;
}

function streamOf(bytes: Uint8Array, chunk = 16_384): ReadableStream<Uint8Array> {
  let offset = 0;
  return new ReadableStream({
    pull(controller) {
      if (offset >= bytes.length) {
        controller.close();
        return;
      }
      controller.enqueue(bytes.slice(offset, offset + chunk));
      offset += chunk;
    },
  });
}

function cdnResponse(
  bytes: Uint8Array,
  { contentType = "video/mp4", declareLength = true } = {},
) {
  return {
    body: streamOf(bytes),
    contentType,
    contentLength: declareLength ? bytes.length : null,
    finalUrl: "https://instagram.fxyz1-1.fna.fbcdn.net/reel.mp4",
  };
}

const candidate = {
  url: "https://instagram.fxyz1-1.fna.fbcdn.net/o1/v/reel.mp4?oe=693F0000&oh=sig",
  durationSeconds: 66.1,
  otherVideos: 0,
};

function deps(storage: VideoStorage | null, overrides: Partial<VideoDeps> = {}): VideoDeps {
  return {
    storage,
    downloader: null,
    fetchStream: vi.fn(async () => cdnResponse(mp4Bytes(200_000))),
    readVideo: vi.fn(async () => ({ video: candidate, playback: "playable" as const })),
    limits: VIDEO_LIMITS,
    now: () => new Date("2026-12-13T09:00:00.000Z"),
    ...overrides,
  };
}

const serviceKey = "videos/d54e52f3e5aca90546a45898c82afbf1.mp4";
const serviceOk = {
  ok: true,
  key: serviceKey,
  bytes: 11_746_645,
  durationSeconds: 24.9,
  width: 720,
  height: 1280,
  hasAudio: true,
};

/**
 * The video download service faked at the HTTP seam: the real client with
 * a `fetch` that answers each call with the given status and JSON body.
 */
function service(status: number, body: unknown) {
  const fetch = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  );
  const downloader: VideoDownloader = createVideoDownloader(
    {
      serviceUrl: "https://video-downloader.test",
      gcs: { bucket: "foodorio", projectId: undefined, clientEmail: "a@b.test", privateKey: "k" },
    },
    { fetch: fetch as unknown as typeof globalThis.fetch, idToken: async () => "token", log: () => {} },
  );
  return { downloader, fetch };
}

const sentUrl = (fetch: ReturnType<typeof service>["fetch"]) =>
  JSON.parse(String((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body)).url;

const fixture = (name: string) =>
  readFile(path.join(import.meta.dirname, "fixtures/instagram", name), "utf8");

describe("Instagram embed: does it play in place", () => {
  it("classifies an embed page as playable, linkOnly, or notVideo", async () => {
    expect(instagramPlayback(await fixture("embed-reel.html"))).toBe("playable");
    expect(instagramPlayback(await fixture("embed-carousel.html"))).toBe("playable");
    // A reel with licensed music: marked as video, but no video file.
    expect(instagramPlayback(await fixture("embed-reel-licensed-music.html"))).toBe("linkOnly");
    expect(instagramPlayback(await fixture("embed-photo.html"))).toBe("notVideo");
    expect(instagramPlayback(await fixture("embed-carousel-photos.html"))).toBe("notVideo");
  });

  it("stays unknown on a page without post data", () => {
    expect(
      instagramPlayback('<html><head><title>Login • Instagram</title></head><body><a href="/accounts/login/">Log in</a></body></html>'),
    ).toBeNull();
  });

  it("returns the playback with the extraction", async () => {
    vi.mocked(fetchPublic).mockClear();
    vi.mocked(fetchPublic).mockResolvedValueOnce({
      body: Buffer.from(await fixture("embed-reel-licensed-music.html")),
      contentType: "text/html",
      finalUrl: "https://www.instagram.com/p/MUSIC1/embed/captioned/",
    });
    vi.mocked(extractWithModel).mockResolvedValueOnce({
      content: { title: "Crispy gnocchi", ingredients: [{ original: "500 g gnocchi" }], steps: [{ text: "Fry." }] },
      warnings: [],
      method: "model-assisted",
      classified: true,
      language: "de",
    });

    const result = await instagramAdapter.extract({
      kind: "url",
      url: "https://www.instagram.com/reel/MUSIC1/",
      normalizedUrl: "https://www.instagram.com/reel/MUSIC1/",
    });

    expect(result.instagramPlayback).toBe("linkOnly");
    expect(result.video).toBeUndefined();
    // The Recipe stores it, so a German Recipe offers no translation into German.
    expect(result.language).toBe("de");
    expect(fetchPublic).toHaveBeenCalledTimes(1);
  });
});

describe("Instagram embed: the video file", () => {
  it("finds the signed video_url of a reel, unescaped, with its duration", async () => {
    expect(instagramVideoCandidate(await fixture("embed-reel.html"))).toEqual({
      url: "https://instagram.fxyz1-1.fna.fbcdn.net/o1/v/t16/f2/m86/reel.mp4?efg=abc&_nc_ht=x&oe=693F0000&oh=sig",
      durationSeconds: 66.105,
      otherVideos: 0,
    });
  });

  it("takes the first video slide of a carousel and counts the others", async () => {
    expect(instagramVideoCandidate(await fixture("embed-carousel.html"))).toEqual({
      url: "https://instagram.fxyz1-1.fna.fbcdn.net/o1/v/t16/f2/m86/slide1.mp4?oe=693F0000&oh=a",
      durationSeconds: null,
      otherVideos: 1,
    });
  });

  it("finds nothing in a photo post or on a host outside Instagram's CDN", async () => {
    expect(instagramVideoCandidate(await fixture("embed-photo.html"))).toBeNull();
    expect(instagramVideoCandidate(await fixture("embed-foreign-host.html"))).toBeNull();
  });

  it("returns the candidate with the extraction, without storing anything", async () => {
    vi.mocked(fetchPublic).mockResolvedValueOnce({
      body: Buffer.from(await fixture("embed-reel.html")),
      contentType: "text/html",
      finalUrl: "https://www.instagram.com/p/REEL1/embed/captioned/",
    });
    vi.mocked(extractWithModel).mockResolvedValueOnce({
      content: {
        title: "Fondant potatoes",
        ingredients: [{ original: "500 g potatoes" }],
        steps: [{ text: "Roast." }],
      },
      warnings: [],
      method: "model-assisted",
      classified: true,
    });

    const result = await instagramAdapter.extract({
      kind: "url",
      url: "https://www.instagram.com/reel/REEL1/",
      normalizedUrl: "https://www.instagram.com/reel/REEL1/",
    });

    expect(result.video).toMatchObject({ durationSeconds: 66.105, otherVideos: 0 });
    expect(result.video?.url).toMatch(/^https:\/\/instagram\.fxyz1-1\.fna\.fbcdn\.net\//);
  });
});

await createPostgresTestDatabase("foodorio_source_video_test");
process.env.PAYLOAD_SECRET = "source-video-integration-test-secret";

let payload: Payload;
let alex: TypedUser;

beforeAll(async () => {
  const [{ default: config }, { getPayload }] = await Promise.all([
    import("../../src/payload.config"),
    import("payload"),
  ]);

  payload = await getPayload({ config });
  await payload.create({
    collection: "users",
    data: { email: "operator@example.test", password: "operator-test-password" },
  });
  await provisionTrialHousehold(payload, {
    origin: "http://localhost:3000",
    accessKeys: { alex: "trial-access-alex", sam: "trial-access-sam" },
  });
  const login = await payload.login({
    collection: "product-accesses",
    data: { username: "trial-member-alex-access", password: "trial-access-alex" },
  });
  alex = login.user!;
  configureCaptureExtraction(async () => {});
});

afterAll(async () => {
  await payload?.destroy();
});

beforeEach(() => {
  vi.mocked(fetchPublicStream).mockReset();
});

const memberReq = () => createLocalReq({ user: alex }, payload);
const trustedReq = () => createLocalReq({}, payload);

const recipe = {
  title: "Fondant potatoes",
  ingredients: [{ original: "500 g potatoes" }],
  steps: [{ text: "Roast." }],
};

async function readyDraft(url: string, draftId: number) {
  await completeDraftExtraction(await trustedReq(), draftId, 1, {
    ok: true,
    content: recipe,
    imageId: null,
    method: "model-assisted",
    warnings: [],
  });
  return payload.findByID({ collection: "capture-drafts", id: draftId });
}

async function newDraft(url: string) {
  const { draftId } = await submitCapture(await memberReq(), url);
  return draftId!;
}

describe("Capture video step", () => {
  it("streams the video into storage and records it on the draft, then on the Source", async () => {
    const { storage, objects } = memoryStorage();
    const draftId = await newDraft("https://www.instagram.com/reel/STORE1/");

    await expect(
      storeCaptureVideo(await trustedReq(), draftId, 1, candidate, deps(storage)),
    ).resolves.toBe("stored");

    const draft = await readyDraft("", draftId);
    expect(draft).toMatchObject({
      status: "ready",
      videoUrl: expect.stringMatching(/^https:\/\/videos\.test\/videos\/[a-f0-9]{32}\.mp4$/),
      videoStorageKey: expect.stringMatching(/^videos\/[a-f0-9]{32}\.mp4$/),
      videoBytes: 200_000,
      videoDurationSeconds: 66.1,
      videoFetchedAt: "2026-12-13T09:00:00.000Z",
    });
    expect(JSON.stringify(draft)).not.toContain("fbcdn");
    expect(objects.get(draft.videoStorageKey!)).toBe(200_000);

    const saved = await confirmCapture(await memberReq(), draftId, recipe, { addToTryQueue: true });
    const source = await payload.findByID({
      collection: "sources",
      id: typeof saved.source === "object" ? saved.source.id : saved.source,
    });
    expect(source).toMatchObject({
      videoUrl: draft.videoUrl,
      videoStorageKey: draft.videoStorageKey,
      videoBytes: 200_000,
    });
    // The confirmed draft is gone; its file now belongs to the Source.
    expect(objects.has(draft.videoStorageKey!)).toBe(true);
  });

  it("never downloads again when the Source already has a video", async () => {
    const { storage } = memoryStorage();
    const first = await newDraft("https://www.instagram.com/reel/AGAIN1/");
    await storeCaptureVideo(await trustedReq(), first, 1, candidate, deps(storage));
    await readyDraft("", first);
    const saved = await confirmCapture(await memberReq(), first, recipe, { addToTryQueue: false });
    const source = await payload.findByID({
      collection: "sources",
      id: typeof saved.source === "object" ? saved.source.id : saved.source,
    });

    // Capture again: a new draft for the same Source.
    const { captureRecipeSource } = await import("../../src/capture/capture-drafts");
    const { draftId } = await captureRecipeSource(await memberReq(), saved.id);
    const again = deps(storage);
    await expect(
      storeCaptureVideo(await trustedReq(), draftId!, 1, candidate, again),
    ).resolves.toBe("kept");
    expect(again.fetchStream).not.toHaveBeenCalled();
    expect(
      (await payload.findByID({ collection: "capture-drafts", id: draftId! })).videoStorageKey,
    ).toBe(source.videoStorageKey);

    // A retried attempt keeps the draft's video as well.
    await expect(
      storeCaptureVideo(await trustedReq(), draftId!, 1, candidate, again),
    ).resolves.toBe("kept");
    expect(again.fetchStream).not.toHaveBeenCalled();
  });

  it.each([
    ["the CDN refuses", () => Promise.reject(new Error("The Source returned HTTP 403."))],
    ["the type is not video/mp4", async () => cdnResponse(mp4Bytes(200_000), { contentType: "text/html" })],
    ["the file is no MP4", async () => cdnResponse(new Uint8Array(200_000).fill(60))],
    ["the file is too small", async () => cdnResponse(mp4Bytes(500))],
  ])("leaves the Capture ready without a video when %s", async (_label, fetchStream) => {
    const { storage, objects } = memoryStorage();
    const draftId = await newDraft(`https://www.instagram.com/reel/FAIL${objects.size}${Date.now()}/`);

    await expect(
      storeCaptureVideo(
        await trustedReq(),
        draftId,
        1,
        candidate,
        deps(storage, { fetchStream: vi.fn(fetchStream) as never }),
      ),
    ).resolves.toBe("failed");

    const draft = await readyDraft("", draftId);
    expect(draft).toMatchObject({ status: "ready", videoUrl: null, videoStorageKey: null });
    expect(objects.size).toBe(0);
  });

  it("stops at the size cap, declared or counted while streaming", async () => {
    const { storage, objects, deleted } = memoryStorage();
    const limits = { ...VIDEO_LIMITS, maxBytes: 100_000 };
    const declared = await newDraft("https://www.instagram.com/reel/BIG1/");
    const counted = await newDraft("https://www.instagram.com/reel/BIG2/");
    const tooLong = await newDraft("https://www.instagram.com/reel/LONG1/");
    const big = vi.fn(async () => cdnResponse(mp4Bytes(300_000)));
    const bigUndeclared = vi.fn(async () =>
      cdnResponse(mp4Bytes(300_000), { declareLength: false }),
    );

    await expect(
      storeCaptureVideo(await trustedReq(), declared, 1, candidate, deps(storage, { limits, fetchStream: big })),
    ).resolves.toBe("failed");
    await expect(
      storeCaptureVideo(
        await trustedReq(),
        counted,
        1,
        candidate,
        deps(storage, { limits, fetchStream: bigUndeclared }),
      ),
    ).resolves.toBe("failed");
    const neverFetched = vi.fn();
    await expect(
      storeCaptureVideo(
        await trustedReq(),
        tooLong,
        1,
        { ...candidate, durationSeconds: 900 },
        deps(storage, { fetchStream: neverFetched }),
      ),
    ).resolves.toBe("failed");

    expect(objects.size).toBe(0);
    // The streamed attempt left a partial object, which was removed.
    expect(deleted.length).toBeGreaterThanOrEqual(1);
    expect(neverFetched).not.toHaveBeenCalled();
  });

  it("stores nothing without video storage or without a video", async () => {
    const draftId = await newDraft("https://www.instagram.com/p/NOSTORE1/");
    await expect(
      storeCaptureVideo(await trustedReq(), draftId, 1, candidate, deps(null)),
    ).resolves.toBe("failed");
    await expect(
      storeCaptureVideo(await trustedReq(), draftId, 1, null, deps(memoryStorage().storage)),
    ).resolves.toBe("none");
    await expect(
      storeCaptureVideo(await trustedReq(), draftId, 99, candidate, deps(memoryStorage().storage)),
    ).resolves.toBe("stale");
  });

  it("releases the file when a draft is discarded or its Recipe deleted", async () => {
    const { storage, objects } = memoryStorage();
    const { videoStorageFromEnv } = await import("../../src/media/video-storage");
    vi.mocked(videoStorageFromEnv).mockReturnValue(storage);

    const discarded = await newDraft("https://www.instagram.com/reel/DISCARD1/");
    await storeCaptureVideo(await trustedReq(), discarded, 1, candidate, deps(storage));
    const discardedKey = (await payload.findByID({ collection: "capture-drafts", id: discarded }))
      .videoStorageKey!;
    await deleteCapture(await memberReq(), discarded);
    expect(objects.has(discardedKey)).toBe(false);

    const kept = await newDraft("https://www.instagram.com/reel/DELETE1/");
    await storeCaptureVideo(await trustedReq(), kept, 1, candidate, deps(storage));
    await readyDraft("", kept);
    const saved = await confirmCapture(await memberReq(), kept, recipe, { addToTryQueue: false });
    const sourceId = typeof saved.source === "object" ? saved.source.id : saved.source;
    const key = (await payload.findByID({ collection: "sources", id: sourceId })).videoStorageKey!;
    expect(objects.has(key)).toBe(true);

    await payload.delete({ collection: "recipes", id: saved.id });
    expect(objects.has(key)).toBe(false);
    expect(await payload.findByID({ collection: "sources", id: sourceId })).toMatchObject({
      videoUrl: null,
      videoStorageKey: null,
    });
    vi.mocked(videoStorageFromEnv).mockReset();
  });
});

describe("When to ask the video download service", () => {
  it("asks only for an Instagram post whose embed gave no video link", () => {
    expect(
      needsVideoDownloader({ url: "https://www.instagram.com/reel/ABC1", instagramPlayback: "linkOnly" }),
    ).toBe("https://www.instagram.com/reel/ABC1/");
    // Unknown playback: the embed page was not readable.
    expect(
      needsVideoDownloader({ url: "https://instagram.com/chef/reels/ABC2/?igsh=x", instagramPlayback: null }),
    ).toBe("https://www.instagram.com/reel/ABC2/");
    expect(
      needsVideoDownloader({ url: "https://www.instagram.com/p/PHOTO/", instagramPlayback: "notVideo" }),
    ).toBeNull();
    expect(
      needsVideoDownloader({ url: "https://www.instagram.com/reel/PLAY/", instagramPlayback: "playable" }),
    ).toBeNull();
    expect(
      needsVideoDownloader({ url: "https://www.youtube.com/watch?v=abc", instagramPlayback: null }),
    ).toBeNull();
  });
});

describe("Capture video step with the video download service", () => {
  async function linkOnlyDraft(url: string) {
    const draftId = await newDraft(url);
    await recordCapturePlayback(await trustedReq(), draftId, 1, "linkOnly");
    return draftId;
  }

  it("records the service's object as the Stored video, without an upload", async () => {
    const { storage, objects } = memoryStorage();
    const { downloader, fetch } = service(200, serviceOk);
    const draftId = await linkOnlyDraft("https://www.instagram.com/reel/SVC1/");

    await expect(
      storeCaptureVideo(await trustedReq(), draftId, 1, null, deps(storage, { downloader })),
    ).resolves.toBe("stored");

    expect(sentUrl(fetch)).toBe("https://www.instagram.com/reel/SVC1/");
    expect(objects.size).toBe(0);
    const draft = await readyDraft("", draftId);
    expect(draft).toMatchObject({
      instagramPlayback: "linkOnly",
      videoUrl: `https://storage.googleapis.com/foodorio/${serviceKey}`,
      videoStorageKey: serviceKey,
      videoBytes: 11_746_645,
      videoDurationSeconds: 24.9,
      videoFetchedAt: "2026-12-13T09:00:00.000Z",
    });

    const saved = await confirmCapture(await memberReq(), draftId, recipe, { addToTryQueue: false });
    const source = await payload.findByID({
      collection: "sources",
      id: typeof saved.source === "object" ? saved.source.id : saved.source,
    });
    expect(source).toMatchObject({ videoStorageKey: serviceKey, instagramPlayback: "linkOnly" });
  });

  it("uses the direct link first and never calls the service then", async () => {
    const { downloader, fetch } = service(200, serviceOk);
    const draftId = await linkOnlyDraft("https://www.instagram.com/reel/SVCDIRECT1/");

    await expect(
      storeCaptureVideo(
        await trustedReq(),
        draftId,
        1,
        candidate,
        deps(memoryStorage().storage, { downloader }),
      ),
    ).resolves.toBe("stored");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does nothing new when the feature is off or the post is a photo", async () => {
    const off = await linkOnlyDraft("https://www.instagram.com/reel/SVCOFF1/");
    await expect(
      storeCaptureVideo(await trustedReq(), off, 1, null, deps(memoryStorage().storage)),
    ).resolves.toBe("none");

    const { downloader, fetch } = service(200, serviceOk);
    const photo = await newDraft("https://www.instagram.com/p/SVCPHOTO1/");
    await recordCapturePlayback(await trustedReq(), photo, 1, "notVideo");
    await expect(
      storeCaptureVideo(await trustedReq(), photo, 1, null, deps(memoryStorage().storage, { downloader })),
    ).resolves.toBe("none");
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [403, "login_required"],
    [422, "too_large"],
    [502, "download_failed"],
  ])("keeps the draft without a video on HTTP %s %s", async (status, code) => {
    const { downloader, fetch } = service(status, { ok: false, code, message: "No." });
    const draftId = await linkOnlyDraft(`https://www.instagram.com/reel/SVCFAIL${status}${code.length}/`);

    await expect(
      storeCaptureVideo(await trustedReq(), draftId, 1, null, deps(memoryStorage().storage, { downloader })),
    ).resolves.toBe("failed");
    // A non-busy failure is never retried.
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await readyDraft("", draftId)).toMatchObject({
      instagramPlayback: "linkOnly",
      videoUrl: null,
      videoStorageKey: null,
    });
  });
});

describe("Use this frame as Recipe image", () => {
  it("makes a video frame the draft image, and confirm keeps it", async () => {
    const { setCaptureDishPhoto } = await import("../../src/capture/capture-inputs");
    const sharp = (await import("sharp")).default;
    const frame = await sharp({
      create: { width: 72, height: 128, channels: 3, background: { r: 200, g: 120, b: 40 } },
    })
      .jpeg()
      .toBuffer();
    const photo = { data: frame, mimeType: "image/jpeg", name: "video-frame.jpg" };

    const plain = await newDraft("https://example.com/no-video-frame");
    await readyDraft("", plain);
    await expect(setCaptureDishPhoto(await memberReq(), plain, photo)).rejects.toThrow(
      /Only a photo Capture/,
    );

    const draftId = await newDraft("https://www.instagram.com/reel/FRAME1/");
    await storeCaptureVideo(await trustedReq(), draftId, 1, candidate, deps(memoryStorage().storage));
    await completeDraftExtraction(await trustedReq(), draftId, 1, {
      ok: true,
      content: { ...recipe, imageUrl: null },
      imageId: null,
      method: "model-assisted",
      warnings: [],
    });

    const mediaId = await setCaptureDishPhoto(await memberReq(), draftId, photo);
    const saved = await confirmCapture(await memberReq(), draftId, recipe, { addToTryQueue: false });
    expect(typeof saved.image === "object" ? saved.image?.id : saved.image).toBe(mediaId);
  });
});

describe("Get video on a Recipe", () => {
  async function savedWithoutVideo(url: string) {
    const draftId = await newDraft(url);
    await readyDraft("", draftId);
    return confirmCapture(await memberReq(), draftId, recipe, { addToTryQueue: false });
  }

  it("stores the video of the Recipe's Instagram Source once", async () => {
    const { storage } = memoryStorage();
    const saved = await savedWithoutVideo("https://www.instagram.com/reel/GET1/");
    const first = deps(storage);

    const updated = await fetchRecipeVideo(await memberReq(), saved.id, first);
    const source = updated.source as { videoUrl?: string | null };
    expect(source.videoUrl).toMatch(/^https:\/\/videos\.test\//);
    expect(first.readVideo).toHaveBeenCalledWith("https://www.instagram.com/reel/GET1");

    const second = deps(storage);
    await fetchRecipeVideo(await memberReq(), saved.id, second);
    expect(second.readVideo).not.toHaveBeenCalled();
    expect(second.fetchStream).not.toHaveBeenCalled();
  });

  it("says plainly when Instagram shares no video", async () => {
    const saved = await savedWithoutVideo("https://www.instagram.com/p/PHOTO1/");
    await expect(
      fetchRecipeVideo(
        await memberReq(),
        saved.id,
        deps(memoryStorage().storage, {
          readVideo: vi.fn(async () => ({ video: null, playback: "notVideo" as const })),
        }),
      ),
    ).rejects.toThrow(/does not share the video file/);
  });

  it("records linkOnly when Instagram shares no video file for a reel", async () => {
    const saved = await savedWithoutVideo("https://www.instagram.com/reel/GETMUSIC1/");
    await expect(
      fetchRecipeVideo(
        await memberReq(),
        saved.id,
        deps(memoryStorage().storage, {
          readVideo: vi.fn(async () => ({ video: null, playback: "linkOnly" as const })),
        }),
      ),
    ).rejects.toThrow(NO_VIDEO_MESSAGE);
    const sourceId = typeof saved.source === "object" ? saved.source.id : saved.source;
    expect(
      (await payload.findByID({ collection: "sources", id: sourceId })).instagramPlayback,
    ).toBe("linkOnly");
  });

  it("gets the video of a linkOnly reel from the service", async () => {
    const saved = await savedWithoutVideo("https://www.instagram.com/reel/GETSVC1/");
    const { downloader, fetch } = service(200, serviceOk);

    const updated = await fetchRecipeVideo(
      await memberReq(),
      saved.id,
      deps(memoryStorage().storage, {
        downloader,
        readVideo: vi.fn(async () => ({ video: null, playback: "linkOnly" as const })),
      }),
    );
    expect(sentUrl(fetch)).toBe("https://www.instagram.com/reel/GETSVC1/");
    expect(updated.source).toMatchObject({
      videoUrl: `https://storage.googleapis.com/foodorio/${serviceKey}`,
      videoStorageKey: serviceKey,
      videoBytes: 11_746_645,
      instagramPlayback: "linkOnly",
    });
  });

  it.each([
    [403, "login_required", /needs a login/],
    [422, "too_large", /larger than 80 MB/],
    [422, "too_long", /longer than 6 minutes/],
    [502, "storage_failed", /could not be stored\. Retry later/],
    [404, "not_found", /post is gone/],
  ])("says plainly why the service gave no video (HTTP %s %s)", async (status, code, message) => {
    const saved = await savedWithoutVideo(`https://www.instagram.com/reel/GETSVCFAIL${code}/`);
    const { downloader } = service(status, { ok: false, code, message: "Service text." });

    await expect(
      fetchRecipeVideo(
        await memberReq(),
        saved.id,
        deps(memoryStorage().storage, {
          downloader,
          readVideo: vi.fn(async () => ({ video: null, playback: "linkOnly" as const })),
        }),
      ),
    ).rejects.toThrow(message);
    const sourceId = typeof saved.source === "object" ? saved.source.id : saved.source;
    expect(await payload.findByID({ collection: "sources", id: sourceId })).toMatchObject({
      videoUrl: null,
      instagramPlayback: "linkOnly",
    });
  });

  it("refuses a Recipe without an Instagram Source", async () => {
    const saved = await savedWithoutVideo("https://example.com/potatoes");
    await expect(
      fetchRecipeVideo(await memberReq(), saved.id, deps(memoryStorage().storage)),
    ).rejects.toThrow(/no Instagram post/);
  });
});

describe("Instagram playback on Sources", () => {
  async function savedWithoutVideo(url: string) {
    const draftId = await newDraft(url);
    await readyDraft("", draftId);
    return confirmCapture(await memberReq(), draftId, recipe, { addToTryQueue: false });
  }

  const sourceOf = async (saved: { source: number | { id: number } }) =>
    payload.findByID({
      collection: "sources",
      id: typeof saved.source === "object" ? saved.source.id : saved.source,
    });

  it("records the Capture's playback on the draft, and confirm hands it to the Source", async () => {
    const draftId = await newDraft("https://www.instagram.com/reel/CAPMUSIC1/");
    await recordCapturePlayback(await trustedReq(), draftId, 1, "linkOnly");
    // A stale attempt changes nothing.
    await recordCapturePlayback(await trustedReq(), draftId, 99, "playable");

    const draft = await readyDraft("", draftId);
    expect(draft.instagramPlayback).toBe("linkOnly");

    const saved = await confirmCapture(await memberReq(), draftId, recipe, { addToTryQueue: false });
    expect((await sourceOf(saved)).instagramPlayback).toBe("linkOnly");
  });

  it("reads the playback of an older Source once, and never again when it is known", async () => {
    const saved = await savedWithoutVideo("https://www.instagram.com/reel/LAZY1/");
    expect((await sourceOf(saved)).instagramPlayback ?? null).toBeNull();
    const readVideo = vi.fn(async () => ({ video: null, playback: "linkOnly" as const }));

    const checked = await checkInstagramPlayback(await memberReq(), saved.id, { readVideo });
    expect(readVideo).toHaveBeenCalledWith("https://www.instagram.com/reel/LAZY1");
    expect((checked.source as { instagramPlayback?: string | null }).instagramPlayback).toBe(
      "linkOnly",
    );

    const again = vi.fn(async () => ({ video: null, playback: "playable" as const }));
    await checkInstagramPlayback(await memberReq(), saved.id, { readVideo: again });
    expect(again).not.toHaveBeenCalled();
    expect((await sourceOf(saved)).instagramPlayback).toBe("linkOnly");
  });

  it("makes no request for a Stored video, and keeps the value unknown when the read fails", async () => {
    const draftId = await newDraft("https://www.instagram.com/reel/LAZYSTORED1/");
    await storeCaptureVideo(await trustedReq(), draftId, 1, candidate, deps(memoryStorage().storage));
    await readyDraft("", draftId);
    const stored = await confirmCapture(await memberReq(), draftId, recipe, { addToTryQueue: false });
    const neverRead = vi.fn(async () => null);
    await checkInstagramPlayback(await memberReq(), stored.id, { readVideo: neverRead });
    expect(neverRead).not.toHaveBeenCalled();

    const failing = await savedWithoutVideo("https://www.instagram.com/reel/LAZYFAIL1/");
    await expect(
      checkInstagramPlayback(await memberReq(), failing.id, {
        readVideo: vi.fn(async () => {
          throw new Error("The Source returned HTTP 429.");
        }),
      }),
    ).resolves.toMatchObject({ id: failing.id });
    expect((await sourceOf(failing)).instagramPlayback ?? null).toBeNull();
  });

  it("refuses a member of another Household without a request", async () => {
    const saved = await savedWithoutVideo("https://www.instagram.com/reel/LAZYOTHER1/");
    const household = await payload.create({
      collection: "households",
      data: { provisioningKey: "playback-other-household" },
    });
    const membership = await payload.create({
      collection: "household-memberships",
      data: { provisioningKey: "playback-other-membership", displayName: "Morgan", household: household.id },
    });
    await payload.create({
      collection: "product-accesses",
      data: {
        provisioningKey: "playback-other-access",
        accessKey: "playback-other-key",
        username: "playback-other-user",
        password: "playback-other-password",
        membership: membership.id,
      },
    });
    const morgan = (
      await payload.login({
        collection: "product-accesses",
        data: { username: "playback-other-user", password: "playback-other-password" },
      })
    ).user!;
    const readVideo = vi.fn(async () => ({ video: null, playback: "linkOnly" as const }));

    await expect(
      checkInstagramPlayback(await createLocalReq({ user: morgan }, payload), saved.id, {
        readVideo,
      }),
    ).rejects.toThrow();
    expect(readVideo).not.toHaveBeenCalled();
    expect((await sourceOf(saved)).instagramPlayback ?? null).toBeNull();
  });
});

// Imported late: the workflow steps load the Payload config, which reads
// DATABASE_URL, so it must come after the test database exists.
const captureExtractionWorkflow = async (draftId: number, attempt: number) => {
  const workflow = await import("../../src/workflows/capture-extraction");
  return workflow.captureExtractionWorkflow(draftId, attempt);
};

describe("Capture workflow with a failing video fetch", () => {
  it("still marks the draft ready, without a video", async () => {
    const { videoStorageFromEnv } = await import("../../src/media/video-storage");
    const { storage, objects } = memoryStorage();
    vi.mocked(videoStorageFromEnv).mockReturnValue(storage);
    vi.mocked(fetchPublicStream).mockRejectedValue(new Error("The Source returned HTTP 403."));
    const extraction: RecipeExtraction = {
      adapter: "instagram",
      content: { ...(await import("../../src/recipes/recipe-content")).normalizeRecipeContent(recipe) },
      estimated: [],
      method: "model-assisted",
      warnings: [],
      video: candidate,
    };
    vi.mocked(extractRecipe).mockResolvedValueOnce(extraction);
    const draftId = await newDraft("https://www.instagram.com/reel/WORKFLOW1/");

    await expect(captureExtractionWorkflow(draftId, 1)).resolves.toEqual({ status: "ready" });

    expect(fetchPublicStream).toHaveBeenCalledTimes(1);
    expect(await payload.findByID({ collection: "capture-drafts", id: draftId })).toMatchObject({
      status: "ready",
      title: "Fondant potatoes",
      videoUrl: null,
    });
    expect(objects.size).toBe(0);
    vi.mocked(videoStorageFromEnv).mockReset();
  });

  it("records linkOnly on the draft when the reel has no video file", async () => {
    vi.mocked(extractRecipe).mockResolvedValueOnce({
      adapter: "instagram",
      content: (await import("../../src/recipes/recipe-content")).normalizeRecipeContent(recipe),
      estimated: [],
      method: "model-assisted",
      warnings: [],
      instagramPlayback: "linkOnly",
    });
    const draftId = await newDraft("https://www.instagram.com/reel/WORKFLOWMUSIC1/");

    await expect(captureExtractionWorkflow(draftId, 1)).resolves.toEqual({ status: "ready" });
    expect(await payload.findByID({ collection: "capture-drafts", id: draftId })).toMatchObject({
      status: "ready",
      instagramPlayback: "linkOnly",
      videoUrl: null,
    });
  });

  it("gets a linkOnly reel's video from the service inside the workflow", async () => {
    const { videoDownloaderFromEnv } = await import("../../src/media/video-downloader");
    const { downloader, fetch } = service(200, serviceOk);
    vi.mocked(videoDownloaderFromEnv).mockReturnValue(downloader);
    vi.mocked(extractRecipe).mockResolvedValueOnce({
      adapter: "instagram",
      content: (await import("../../src/recipes/recipe-content")).normalizeRecipeContent(recipe),
      estimated: [],
      method: "model-assisted",
      warnings: [],
      instagramPlayback: "linkOnly",
    });
    const draftId = await newDraft("https://www.instagram.com/reel/WORKFLOWSVC1/");

    await expect(captureExtractionWorkflow(draftId, 1)).resolves.toEqual({ status: "ready" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await payload.findByID({ collection: "capture-drafts", id: draftId })).toMatchObject({
      status: "ready",
      instagramPlayback: "linkOnly",
      videoStorageKey: serviceKey,
      videoUrl: `https://storage.googleapis.com/foodorio/${serviceKey}`,
    });
    vi.mocked(videoDownloaderFromEnv).mockReset();
  });

  it("stores the video when the fetch works", async () => {
    const { videoStorageFromEnv } = await import("../../src/media/video-storage");
    const { storage } = memoryStorage();
    vi.mocked(videoStorageFromEnv).mockReturnValue(storage);
    vi.mocked(fetchPublicStream).mockResolvedValue(cdnResponse(mp4Bytes(150_000)));
    vi.mocked(extractRecipe).mockResolvedValueOnce({
      adapter: "instagram",
      content: (await import("../../src/recipes/recipe-content")).normalizeRecipeContent(recipe),
      estimated: [],
      method: "model-assisted",
      warnings: [],
      video: candidate,
    });
    const draftId = await newDraft("https://www.instagram.com/reel/WORKFLOW2/");

    await expect(captureExtractionWorkflow(draftId, 1)).resolves.toEqual({ status: "ready" });
    expect(await payload.findByID({ collection: "capture-drafts", id: draftId })).toMatchObject({
      status: "ready",
      videoBytes: 150_000,
      videoUrl: expect.stringMatching(/^https:\/\/videos\.test\//),
    });
    vi.mocked(videoStorageFromEnv).mockReset();
  });
});

vi.mock("../../src/media/video-downloader", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/media/video-downloader")>();
  return { ...actual, videoDownloaderFromEnv: vi.fn(() => null) };
});

vi.mock("../../src/media/video-storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/media/video-storage")>();
  return { ...actual, videoStorageFromEnv: vi.fn(() => null) };
});
