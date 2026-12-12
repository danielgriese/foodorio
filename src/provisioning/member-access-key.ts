import { createHmac } from "node:crypto";

/**
 * Pure helpers for the production Household's member list and access keys.
 * The provisioning CLI and `npm run access:links` share them, so the owner
 * can recompute every member's link locally from the same two values.
 */

export const MAX_HOUSEHOLD_MEMBERS = 6;
export const MIN_ACCESS_SECRET_LENGTH = 32;

/** A stable, URL-safe identity for a display name ("Jürgen B." -> "jurgen-b"). */
export function memberSlug(displayName: string): string {
  return displayName
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Parses `HOUSEHOLD_MEMBERS` ("Daniel, Anna"): trims names and rejects an
 * empty list, more than six names, empty names, and duplicates (ignoring case
 * and accents, because those map to the same access key).
 */
export function parseHouseholdMembers(raw: string | undefined): string[] {
  const names = (raw ?? "").split(",").map((name) => name.trim());

  if (names.length === 1 && names[0] === "") {
    throw new Error("HOUSEHOLD_MEMBERS needs at least one name, for example \"Daniel,Anna\".");
  }
  if (names.some((name) => name === "")) {
    throw new Error("HOUSEHOLD_MEMBERS contains an empty name. Remove the extra comma.");
  }
  if (names.length > MAX_HOUSEHOLD_MEMBERS) {
    throw new Error(`HOUSEHOLD_MEMBERS allows at most ${MAX_HOUSEHOLD_MEMBERS} names.`);
  }

  const seen = new Map<string, string>();
  for (const name of names) {
    const slug = memberSlug(name);
    if (!slug) {
      throw new Error(`The member name "${name}" needs at least one letter or digit.`);
    }
    const earlier = seen.get(slug);
    if (earlier !== undefined) {
      throw new Error(`HOUSEHOLD_MEMBERS names "${earlier}" and "${name}" are the same member.`);
    }
    seen.set(slug, name);
  }

  return names;
}

export function assertAccessSecret(secret: string | undefined): string {
  if (!secret || secret.length < MIN_ACCESS_SECRET_LENGTH) {
    throw new Error(
      `HOUSEHOLD_ACCESS_SECRET must be at least ${MIN_ACCESS_SECRET_LENGTH} characters (generate one with: openssl rand -hex 32).`,
    );
  }

  return secret;
}

/** HMAC-SHA256(secret, "foodorio-member:" + slug(displayName)), hex. */
export function deriveMemberAccessKey(secret: string, displayName: string): string {
  return createHmac("sha256", secret)
    .update(`foodorio-member:${memberSlug(displayName)}`)
    .digest("hex");
}

export function memberAccessUrl(origin: string, accessKey: string): string {
  return `${origin.replace(/\/+$/, "")}/enter/${encodeURIComponent(accessKey)}`;
}
