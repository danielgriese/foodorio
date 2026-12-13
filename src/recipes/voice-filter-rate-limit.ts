import { VOICE_RATE_LIMIT } from "./voice-filter-limits";

/**
 * Rate limit for the voice filter: at most VOICE_RATE_LIMIT model calls per
 * Household member in a fixed one-minute window. Same pattern as the share
 * endpoint (../capture/share-rate-limit.ts): in memory, per server
 * instance, so on Vercel the real ceiling is a small multiple of the
 * limit. Enough to stop a stuck button or a script from running up cost.
 */
export const VOICE_RATE_WINDOW_MS = 60_000;

const MAX_TRACKED_KEYS = 1_000;

type Window = { startedAt: number; count: number };

const windows = new Map<string, Window>();

/** Counts one request for the member. False when the member is over the limit in this window. */
export function takeVoiceFilterRequest(
  memberKey: string,
  now = Date.now(),
  limit = VOICE_RATE_LIMIT,
): boolean {
  const current = windows.get(memberKey);

  if (!current || now - current.startedAt >= VOICE_RATE_WINDOW_MS) {
    if (windows.size >= MAX_TRACKED_KEYS) {
      for (const [trackedKey, window] of windows) {
        if (now - window.startedAt >= VOICE_RATE_WINDOW_MS) {
          windows.delete(trackedKey);
        }
      }
    }
    windows.set(memberKey, { startedAt: now, count: 1 });
    return true;
  }

  current.count += 1;
  return current.count <= limit;
}

/** Forgets every window (for tests). */
export function resetVoiceFilterRateLimit(): void {
  windows.clear();
}
