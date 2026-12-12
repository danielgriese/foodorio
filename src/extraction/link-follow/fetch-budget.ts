import { fetchPublic, type PublicFetchResult } from "../../sources/public-fetch";

/**
 * The follow-up search of one Workflow run is bounded: at most `maxFetches`
 * public fetches and `timeLimitMs` wall time. Every fetch goes through
 * `fetchPublic` (SSRF guard, honest User-Agent, size cap) unless a test
 * passes a fake.
 */
export type PageFetch = (
  url: string,
  options: { accept: string; maxBytes: number; timeoutMs?: number },
) => Promise<PublicFetchResult>;

export class BudgetExhaustedError extends Error {
  constructor(reason: string) {
    super(`The search budget is used up (${reason}).`);
  }
}

export type FetchBudget = {
  fetch: PageFetch;
  /** Fetches started so far. */
  readonly used: number;
  readonly remainingFetches: number;
  /** Milliseconds left before the deadline. */
  remainingMs(): number;
  /** The fetched URLs in order, for diagnostics and tests. */
  readonly log: string[];
};

export const DEFAULT_MAX_FETCHES = 8;
export const DEFAULT_TIME_LIMIT_MS = 45_000;
const PER_FETCH_TIMEOUT_MS = 15_000;

export function createFetchBudget({
  fetch = fetchPublic,
  maxFetches = DEFAULT_MAX_FETCHES,
  timeLimitMs = DEFAULT_TIME_LIMIT_MS,
  now = Date.now,
}: {
  fetch?: PageFetch;
  maxFetches?: number;
  timeLimitMs?: number;
  now?: () => number;
} = {}): FetchBudget {
  const deadline = now() + timeLimitMs;
  const log: string[] = [];

  const remainingMs = () => Math.max(0, deadline - now());

  return {
    log,
    get used() {
      return log.length;
    },
    get remainingFetches() {
      return Math.max(0, maxFetches - log.length);
    },
    remainingMs,
    async fetch(url, options) {
      if (log.length >= maxFetches) {
        throw new BudgetExhaustedError(`${maxFetches} fetches`);
      }

      const left = remainingMs();

      if (left < 1_000) {
        throw new BudgetExhaustedError("time limit");
      }

      log.push(url);
      return fetch(url, {
        ...options,
        timeoutMs: Math.min(options.timeoutMs ?? PER_FETCH_TIMEOUT_MS, left),
      });
    },
  };
}
