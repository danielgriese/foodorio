import { gcsConfigFromEnv, gcsPublicUrl, type GcsConfig } from "./video-storage";

/**
 * Client of the video download service (danielgriese/foodorio-video-downloader,
 * a Cloud Run service with yt-dlp). Foodorio sends it a public page URL; the
 * service downloads the video, writes an MP4 into Foodorio's own bucket as
 * `videos/<32 hex>.mp4`, and answers with the object key and metadata. The
 * file never passes through Foodorio.
 *
 * Source-agnostic: this module knows nothing about which pages to send. The
 * rule for that lives in one function, `needsVideoDownloader` in
 * src/sources/source-video.ts.
 *
 * Configured by `VIDEO_DOWNLOADER_URL` plus the `GCS_*` values (the service
 * writes into that bucket, and the same service account signs the Google ID
 * token the service requires). Without them there is no downloader and
 * Foodorio behaves as before. Contract: docs/INTEGRATION.md of the service.
 */

/** The service's own error codes, plus the answers of Google's front end. */
export type VideoDownloadCode =
  // From the service (JSON body with `ok: false`).
  | "bad_request"
  | "login_required"
  | "not_found"
  | "not_video"
  | "too_large"
  | "too_long"
  | "download_failed"
  | "storage_failed"
  // From Cloud Run's front end or the network.
  | "unauthorized"
  | "busy"
  | "timeout"
  | "unavailable";

export type VideoDownloadResult =
  | {
      ok: true;
      /** Object name in the bucket, `videos/<32 hex>.mp4`. */
      key: string;
      /** Public URL of the object. */
      url: string;
      bytes: number;
      durationSeconds: number | null;
      width: number | null;
      height: number | null;
      hasAudio: boolean | null;
    }
  | { ok: false; code: VideoDownloadCode; message: string; status: number | null };

export type VideoDownloader = {
  downloadVideo(pageUrl: string): Promise<VideoDownloadResult>;
};

export type VideoDownloaderConfig = {
  /** Service URL without path; also the ID token audience. */
  serviceUrl: string;
  gcs: GcsConfig;
};

export const VIDEO_DOWNLOADER_LIMITS = {
  /** The service stops at 100 s and Cloud Run at 120 s; a cold start adds a few. */
  timeoutMs: 130_000,
  /** One instance takes one request at a time: on 429 wait, then ask once more. */
  busyWaitMs: 30_000,
  busyRetries: 1,
};

export type VideoDownloaderDeps = {
  fetch: typeof fetch;
  /** A Google ID token for the audience. */
  idToken: (audience: string) => Promise<string>;
  sleep: (ms: number) => Promise<void>;
  limits: typeof VIDEO_DOWNLOADER_LIMITS;
  log: (line: string) => void;
};

const SERVICE_CODES = new Set<VideoDownloadCode>([
  "bad_request",
  "login_required",
  "not_found",
  "not_video",
  "too_large",
  "too_long",
  "download_failed",
  "storage_failed",
]);

const KEY = /^videos\/[a-f0-9]{32}\.mp4$/;

export function videoDownloaderConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): VideoDownloaderConfig | null {
  const raw = env.VIDEO_DOWNLOADER_URL?.trim();
  const gcs = gcsConfigFromEnv(env);

  if (!raw || !gcs) {
    return null;
  }

  // The audience must be the service URL exactly, with no path.
  return { serviceUrl: raw.replace(/\/+$/, ""), gcs };
}

// ID tokens live 1 h; one is reused for 50 min. `fetchIdToken` asks Google
// for a new token on every call.
const tokenCache = new Map<string, { token: string; until: number }>();
const TOKEN_REUSE_MS = 50 * 60_000;

function googleIdToken(gcs: GcsConfig) {
  return async (audience: string): Promise<string> => {
    const cached = tokenCache.get(audience);

    if (cached && Date.now() < cached.until) {
      return cached.token;
    }

    // Loaded on first use, like @google-cloud/storage.
    const { JWT } = await import("google-auth-library");
    const token = await new JWT({ email: gcs.clientEmail, key: gcs.privateKey }).fetchIdToken(
      audience,
    );
    tokenCache.set(audience, { token, until: Date.now() + TOKEN_REUSE_MS });
    return token;
  };
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function failure(
  code: VideoDownloadCode,
  message: string,
  status: number | null,
): VideoDownloadResult {
  return { ok: false, code, message, status };
}

/** Reads one answer of the service, or of Google's front end in front of it. */
async function readAnswer(response: Response, gcs: GcsConfig): Promise<VideoDownloadResult> {
  const body: unknown = await response.json().catch(() => null);
  const status = response.status;

  // Only the service answers with JSON that has `ok`.
  if (body && typeof body === "object" && typeof (body as { ok?: unknown }).ok === "boolean") {
    const answer = body as Record<string, unknown>;

    if (answer.ok === true) {
      const key = typeof answer.key === "string" ? answer.key : "";
      const bytes = numberOrNull(answer.bytes);

      if (!KEY.test(key) || bytes == null) {
        return failure("download_failed", "The service answered without a valid object key.", status);
      }

      return {
        ok: true,
        key,
        url: gcsPublicUrl(gcs.bucket, key),
        bytes,
        durationSeconds: numberOrNull(answer.durationSeconds),
        width: numberOrNull(answer.width),
        height: numberOrNull(answer.height),
        hasAudio: typeof answer.hasAudio === "boolean" ? answer.hasAudio : null,
      };
    }

    const code = answer.code as VideoDownloadCode;
    const message = typeof answer.message === "string" ? answer.message : `HTTP ${status}`;
    return failure(SERVICE_CODES.has(code) ? code : "download_failed", message, status);
  }

  if (status === 401 || status === 403) {
    return failure("unauthorized", `HTTP ${status} from Cloud Run (ID token refused).`, status);
  }
  if (status === 429) {
    return failure("busy", "HTTP 429 from Cloud Run (the one instance is busy).", status);
  }
  if (status === 504) {
    return failure("timeout", "HTTP 504 from Cloud Run (over the request timeout).", status);
  }
  return failure("unavailable", `HTTP ${status} from Cloud Run.`, status);
}

export function createVideoDownloader(
  config: VideoDownloaderConfig,
  deps: Partial<VideoDownloaderDeps> = {},
): VideoDownloader {
  const {
    fetch: fetchImpl = fetch,
    idToken = googleIdToken(config.gcs),
    sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    limits = VIDEO_DOWNLOADER_LIMITS,
    log = (line: string) => console.info(line),
  } = deps;

  async function once(pageUrl: string): Promise<VideoDownloadResult> {
    let token: string;

    try {
      token = await idToken(config.serviceUrl);
    } catch (error) {
      return failure(
        "unauthorized",
        `No ID token: ${error instanceof Error ? error.message : String(error)}`,
        null,
      );
    }

    try {
      const response = await fetchImpl(`${config.serviceUrl}/download`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ url: pageUrl }),
        signal: AbortSignal.timeout(limits.timeoutMs),
      });
      return await readAnswer(response, config.gcs);
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      return name === "TimeoutError" || name === "AbortError"
        ? failure("timeout", `No answer within ${limits.timeoutMs} ms.`, null)
        : failure(
            "unavailable",
            `The service could not be reached: ${error instanceof Error ? error.message : String(error)}`,
            null,
          );
    }
  }

  return {
    async downloadVideo(pageUrl) {
      for (let attempt = 0; ; attempt += 1) {
        const started = Date.now();
        const result = await once(pageUrl);
        // One line per call; never the token.
        log(
          `[video-downloader] url=${pageUrl} status=${result.ok ? 200 : (result.status ?? "none")} ` +
            `result=${result.ok ? "ok" : result.code} ms=${Date.now() - started}` +
            (result.ok ? ` bytes=${result.bytes} duration=${result.durationSeconds ?? "?"}` : ""),
        );

        if (result.ok || result.code !== "busy" || attempt >= limits.busyRetries) {
          return result;
        }

        await sleep(limits.busyWaitMs);
      }
    },
  };
}

/** The downloader for this environment, or null when the feature is off. */
export function videoDownloaderFromEnv(env: NodeJS.ProcessEnv = process.env): VideoDownloader | null {
  const config = videoDownloaderConfigFromEnv(env);
  return config ? createVideoDownloader(config) : null;
}

/**
 * Asks the service for the video of a public page. Without configuration
 * the answer is a failure with code `unavailable`; check
 * `videoDownloaderFromEnv()` first to tell "off" from "failed".
 */
export async function downloadVideo(pageUrl: string): Promise<VideoDownloadResult> {
  const downloader = videoDownloaderFromEnv();
  return downloader
    ? downloader.downloadVideo(pageUrl)
    : failure("unavailable", "VIDEO_DOWNLOADER_URL is not set.", null);
}
