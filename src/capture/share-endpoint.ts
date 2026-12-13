import type { Payload } from "payload";

import { i18nFor } from "../i18n/create-i18n";
import { pickLanguage } from "../i18n/pick-language";
import { memberMessage, type ServerMessageKey } from "../i18n/server-messages";
import type { UiLanguage } from "../i18n/settings";
import { DEFAULT_APP_LANGUAGE } from "../recipes/languages";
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
 * notification. iOS shows it outside the interface, so the endpoint writes
 * it in the member's language itself (docs/i18n.md, "Server messages").
 * The token is never logged and never echoed.
 */

/** Largest body read: a share sentence and a link fit many times over. */
export const MAX_SHARE_BODY_BYTES = 16_384;

/** The English texts (the answer without a language preference). */
export const SHARE_MESSAGES = {
  started: memberMessage("share.started"),
  unauthorized: memberMessage("share.unauthorized"),
  noLink: memberMessage("share.noLink"),
  rateLimited: memberMessage("share.rateLimited"),
  badRequest: memberMessage("share.badRequest"),
  tooLarge: memberMessage("share.tooLarge"),
  crossOrigin: memberMessage("share.crossOrigin"),
  failed: memberMessage("share.failed"),
  methodNotAllowed: memberMessage("share.methodNotAllowed"),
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
  readonly key: ServerMessageKey;

  constructor(readonly status: 400 | 413) {
    super(status === 413 ? SHARE_MESSAGES.tooLarge : SHARE_MESSAGES.badRequest);
    this.key = status === 413 ? "share.tooLarge" : "share.badRequest";
  }
}

/** A share answer text in one language. */
function shareText(
  language: UiLanguage,
  key: ServerMessageKey,
  params?: Record<string, string>,
): string {
  // The key is typed above; i18next's own key types do not follow a variable key.
  return (i18nFor(language).t as (key: string, options: object) => string)(key, {
    ns: "server",
    ...params,
  });
}

/**
 * The language of the answer: the member's language setting once the token
 * names the member, else the request's `Accept-Language`, else English.
 */
function shareLanguage(request: Request, memberLanguage?: unknown): UiLanguage {
  return pickLanguage({
    member: memberLanguage,
    acceptLanguage: request.headers.get("accept-language"),
  });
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
  let language = shareLanguage(request);

  if (fromForeignPage(request, appOrigins)) {
    return fail(shareText(language, "share.crossOrigin"), 403);
  }

  let body: ShareBody;
  try {
    body = await readBody(request);
  } catch (error) {
    if (error instanceof BodyError) {
      return fail(shareText(language, error.key), error.status);
    }
    throw error;
  }

  const token = bearerToken(request) ?? body.token?.trim() ?? null;
  const member = token ? await authenticateShareToken(payload, token) : null;
  if (!token || !member) {
    return fail(shareText(language, "share.unauthorized"), 401, {
      "www-authenticate": 'Bearer realm="foodorio-share"',
    });
  }
  // The member's language setting wins over the request header. A membership
  // saved before the setting existed reads in the default language.
  language = shareLanguage(request, member.language ?? DEFAULT_APP_LANGUAGE);

  if (!takeShareRequest(hashShareToken(token))) {
    return fail(shareText(language, "share.rateLimited"), 429, { "retry-after": "60" });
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
    return fail(shareText(language, "share.noLink"), 422);
  }

  const authenticatedAt = performance.now();
  try {
    const result = await submitLinkCapture(member.req, link);
    logShareTiming(result.outcome, timing, authenticatedAt);
    const title = result.title?.trim() || undefined;
    const message =
      result.outcome === "started"
        ? shareText(language, "share.started")
        : result.outcome === "already-saved"
          ? title
            ? shareText(language, "share.alreadySavedTitled", { title })
            : shareText(language, "share.alreadySaved")
          : title
            ? shareText(language, "share.alreadyCapturingTitled", { title })
            : shareText(language, "share.alreadyCapturing");

    return json({ ok: true, status: result.outcome, title, message }, 200);
  } catch (error) {
    logShareTiming("failed", timing, authenticatedAt);
    // Logs the Capture error only; the request (and the token) is not logged.
    payload.logger.error({
      err: error,
      msg: `Shortcut share for Household ${member.householdId} failed.`,
    });
    return fail(shareText(language, "share.failed"), 500);
  }
}

/** A GET (or any other method) is not how the Shortcut talks to Foodorio. */
export function shareMethodNotAllowed(request?: Request): Response {
  const language = request ? shareLanguage(request) : "en";
  return fail(shareText(language, "share.methodNotAllowed"), 405, { allow: "POST" });
}
