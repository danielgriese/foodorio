import type { Payload } from "payload";

import { submitLinkCapture, type LinkCaptureOutcome } from "./capture-drafts";
import { takeShareRequest } from "./share-rate-limit";
import { authenticateShareToken, hashShareToken } from "./share-tokens";
import { extractLinkFromText } from "./shared-url";

/**
 * POST /api/captures/share: the iPhone "Save to Foodorio" Shortcut sends the
 * shared link here with the member's share token, and Foodorio starts a
 * Capture for the member's Household. No browser, no session, no cookies.
 *
 * Body: JSON `{ "text": "...", "url": "..." }`, a form
 * (`application/x-www-form-urlencoded` or `multipart/form-data`) with the same
 * fields, or plain text (the shared text itself). Token: the
 * `Authorization: Bearer <token>` header, or a `token` field in a JSON or form
 * body when the Shortcut cannot set headers.
 *
 * The answer is short JSON with a `message` the Shortcut shows as a
 * notification. The token is never logged and never echoed.
 */

/** Largest body read: a share sentence and a link fit many times over. */
export const MAX_SHARE_BODY_BYTES = 16_384;

export const SHARE_MESSAGES = {
  started: "Saved to Foodorio: capturing…",
  unauthorized:
    "Foodorio did not accept this share token. Create a new one on the Household screen and paste it into the Shortcut.",
  noLink: "Foodorio found no link in what you shared. Share a post or recipe page that has a link.",
  rateLimited: "Too many shares in one minute. Wait a moment, then share again.",
  badRequest: "Foodorio could not read what the Shortcut sent.",
  tooLarge: "What the Shortcut sent is too large. Share only the link.",
  crossOrigin: "This address is for the Foodorio Shortcut, not for web pages.",
  failed: "Foodorio could not save this link. Try again in a moment.",
  methodNotAllowed: "Send the link with POST. See Household → Share from iPhone.",
} as const;

export type ShareSuccess = {
  ok: true;
  status: LinkCaptureOutcome;
  title?: string;
  message: string;
};

export type ShareFailure = { ok: false; message: string };

type ShareBody = {
  text: string | null;
  url: string | null;
  token: string | null;
  other?: string | null;
  shape?: string;
};

class BodyError extends Error {
  constructor(readonly status: 400 | 413) {
    super(status === 413 ? SHARE_MESSAGES.tooLarge : SHARE_MESSAGES.badRequest);
  }
}

function json(body: ShareSuccess | ShareFailure, status: number, extra?: HeadersInit) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store", ...extra },
  });
}

function fail(message: string, status: number, extra?: HeadersInit) {
  return json({ ok: false, message }, status, extra);
}

function stringField(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Every string inside a value, whatever the Shortcut nested it in. */
function stringsIn(value: unknown, depth = 0): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (!value || typeof value !== "object" || depth > 3) {
    return [];
  }
  return Object.values(value).flatMap((item) => stringsIn(item, depth + 1));
}

/** Key names with value types and lengths: enough to see what a Shortcut sent, no content. */
function describeShape(record: Record<string, unknown>): string {
  return Object.entries(record)
    .slice(0, 10)
    .map(([key, value]) => {
      const kind = Array.isArray(value) ? "array" : value === null ? "null" : typeof value;
      const size = typeof value === "string" ? `(${value.length})` : "";
      return `${key.slice(0, 30)}:${kind}${size}`;
    })
    .join(", ");
}

function fromRecord(record: Record<string, unknown>): ShareBody {
  // A Shortcut may name the field differently or wrap the shared item in a
  // list or dictionary. Any other string in the body can still hold the link.
  const rest = Object.entries(record)
    .filter(([key]) => !["text", "url", "token"].includes(key))
    .flatMap(([, value]) => stringsIn(value));
  const nested = [record.text, record.url]
    .filter((value) => typeof value !== "string")
    .flatMap((value) => stringsIn(value));

  return {
    text: stringField(record.text),
    url: stringField(record.url),
    token: stringField(record.token),
    other: [...nested, ...rest].join("\n") || null,
    shape: describeShape(record),
  };
}

function fromJson(raw: string): ShareBody {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new BodyError(400);
  }
  if (typeof parsed === "string") {
    return { text: parsed, url: null, token: null };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new BodyError(400);
  }
  return fromRecord(parsed as Record<string, unknown>);
}

async function readBody(request: Request): Promise<ShareBody> {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_SHARE_BODY_BYTES) {
    throw new BodyError(413);
  }

  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();

  if (contentType.startsWith("multipart/form-data")) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new BodyError(400);
    }
    return fromRecord(Object.fromEntries(form.entries()));
  }

  const raw = await request.text();
  if (raw.length > MAX_SHARE_BODY_BYTES) {
    throw new BodyError(413);
  }

  if (contentType.startsWith("application/x-www-form-urlencoded")) {
    return fromRecord(Object.fromEntries(new URLSearchParams(raw)));
  }
  if (contentType.includes("json")) {
    return fromJson(raw);
  }
  // Plain text, or no content type: a JSON object still counts as JSON.
  if (raw.trimStart().startsWith("{")) {
    try {
      return fromJson(raw);
    } catch {
      // Not JSON after all: read it as the shared text.
    }
  }
  return { text: raw, url: null, token: null };
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  const match = header?.match(/^Bearer\s+(\S+)\s*$/i);
  return match ? match[1] : null;
}

/**
 * A browser sends `Origin` on a cross-origin POST; the Shortcut does not.
 * A request from another site's page is refused, so a web page cannot use a
 * token it got hold of through the member's browser.
 */
function fromForeignPage(request: Request, appOrigins: readonly string[]): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return false;
  }
  return origin !== new URL(request.url).origin && !appOrigins.includes(origin);
}

/** `performance.now()` marks of the route: request start, and Payload ready. */
export type ShareTiming = { startedAt: number; payloadReadyAt: number };

/**
 * One line per accepted share: where the Shortcut's wait went. A cold
 * function's first Postgres connection once took 29 s of a 35 s share.
 */
function logShareTiming(
  outcome: string,
  timing: ShareTiming | undefined,
  authenticatedAt: number,
) {
  if (!timing) {
    return;
  }
  const now = performance.now();
  const ms = (from: number, to: number) => Math.round(to - from);
  console.info(
    `[share] ${outcome} in ${ms(timing.startedAt, now)} ms: ` +
      `payload ${ms(timing.startedAt, timing.payloadReadyAt)} ms, ` +
      `auth ${ms(timing.payloadReadyAt, authenticatedAt)} ms, ` +
      `capture ${ms(authenticatedAt, now)} ms`,
  );
}

export async function handleShareCapture(
  request: Request,
  payload: Payload,
  {
    appOrigins = [],
    timing,
  }: { appOrigins?: readonly string[]; timing?: ShareTiming } = {},
): Promise<Response> {
  if (fromForeignPage(request, appOrigins)) {
    return fail(SHARE_MESSAGES.crossOrigin, 403);
  }

  let body: ShareBody;
  try {
    body = await readBody(request);
  } catch (error) {
    if (error instanceof BodyError) {
      return fail(error.message, error.status);
    }
    throw error;
  }

  const token = bearerToken(request) ?? body.token?.trim() ?? null;
  const member = token ? await authenticateShareToken(payload, token) : null;
  if (!token || !member) {
    return fail(SHARE_MESSAGES.unauthorized, 401, {
      "www-authenticate": 'Bearer realm="foodorio-share"',
    });
  }

  if (!takeShareRequest(hashShareToken(token))) {
    return fail(SHARE_MESSAGES.rateLimited, 429, { "retry-after": "60" });
  }

  // The link may sit in `url` or inside a share sentence in `text`.
  const link =
    extractLinkFromText(body.url) ??
    extractLinkFromText(body.text) ??
    extractLinkFromText(body.other ?? null);
  if (!link) {
    // Shape only: no token and no shared content reaches the log.
    console.warn(
      `[share] no link found. content-type=${request.headers.get("content-type") ?? "none"} ` +
        `body=${body.shape ?? `text(${body.text?.length ?? 0})`}`,
    );
    return fail(SHARE_MESSAGES.noLink, 422);
  }

  const authenticatedAt = performance.now();
  try {
    const result = await submitLinkCapture(member.req, link);
    logShareTiming(result.outcome, timing, authenticatedAt);
    const title = result.title?.trim() || undefined;
    const message =
      result.outcome === "started"
        ? SHARE_MESSAGES.started
        : result.outcome === "already-saved"
          ? `Already in Foodorio${title ? `: ${title}` : "."}`
          : `Already in your Captures${title ? `: ${title}` : ""}. Open Foodorio to review it.`;

    return json({ ok: true, status: result.outcome, title, message }, 200);
  } catch (error) {
    logShareTiming("failed", timing, authenticatedAt);
    // Logs the Capture error only; the request (and the token) is not logged.
    payload.logger.error({
      err: error,
      msg: `Shortcut share for Household ${member.householdId} failed.`,
    });
    return fail(SHARE_MESSAGES.failed, 500);
  }
}

/** A GET (or any other method) is not how the Shortcut talks to Foodorio. */
export function shareMethodNotAllowed(): Response {
  return fail(SHARE_MESSAGES.methodNotAllowed, 405, { allow: "POST" });
}
