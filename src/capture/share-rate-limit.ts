/**
 * Rate limit for the iPhone Shortcut endpoint: at most SHARE_RATE_LIMIT
 * requests per share token in a fixed one-minute window.
 *
 * In memory, per server instance. On Vercel several instances may run, so
 * the real ceiling is a small multiple of the limit. That is enough for its
 * purpose: stop a looping Shortcut or a leaked token from flooding the
 * Capture queue. Keys are token hashes, never tokens.
 */
export const SHARE_RATE_LIMIT = 30;
export const SHARE_RATE_WINDOW_MS = 60_000;

const MAX_TRACKED_KEYS = 1_000;

type Window = { startedAt: number; count: number };

const windows = new Map<string, Window>();

/** Counts one request for `key`. False when the key is over the limit in this window. */
export function takeShareRequest(
  key: string,
  now = Date.now(),
  limit = SHARE_RATE_LIMIT,
): boolean {
  const current = windows.get(key);

  if (!current || now - current.startedAt >= SHARE_RATE_WINDOW_MS) {
    if (windows.size >= MAX_TRACKED_KEYS) {
      for (const [trackedKey, window] of windows) {
        if (now - window.startedAt >= SHARE_RATE_WINDOW_MS) {
          windows.delete(trackedKey);
        }
      }
    }
    windows.set(key, { startedAt: now, count: 1 });
    return true;
  }

  current.count += 1;
  return current.count <= limit;
}

/** Forgets every window (for tests). */
export function resetShareRateLimit(): void {
  windows.clear();
}
