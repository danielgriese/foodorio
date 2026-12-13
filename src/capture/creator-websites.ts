import type { PayloadRequest } from "payload";

import { extractLinkFromText } from "./shared-url";
import { hostKind } from "../extraction/link-follow/hosts";
import { memberMessage } from "../i18n/server-messages";

/**
 * Creator website memory per Household: `handle → website`. Read and
 * written by the trusted Capture workflow (household id from the draft) and
 * by a Household member who enters the website on a Capture draft.
 */
export type CreatorPlatform = "instagram";

export function normalizeHandle(handle: string): string {
  return handle.trim().replace(/^@/, "").toLowerCase();
}

/**
 * Accepts "minimalistbaker.com", "https://www.zuckerjagdwurst.com/de/archiv/1",
 * or a recipe page URL. Refuses Instagram and non-HTTP(S) values.
 */
export function normalizeWebsiteInput(value: string): string {
  // A pasted sentence with a link keeps only the link; a bare domain stays as typed.
  const trimmed = extractLinkFromText(value) ?? value.trim();
  let url: URL;

  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error(memberMessage("capture.creatorWebsiteMissing"));
  }

  if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname.includes(".")) {
    throw new Error(memberMessage("capture.creatorWebsiteMissing"));
  }

  if (hostKind(url.toString()) === "instagram") {
    throw new Error(memberMessage("capture.creatorWebsiteIsInstagram"));
  }

  url.hash = "";
  return url.toString();
}

function identityKey(householdId: number | string, platform: CreatorPlatform, handle: string) {
  return `${householdId}:${platform}:${normalizeHandle(handle)}`;
}

export async function findCreatorWebsite(
  req: PayloadRequest,
  { householdId, handle, platform = "instagram" }: { householdId: number | string; handle: string; platform?: CreatorPlatform },
): Promise<string | null> {
  const found = await req.payload.find({
    collection: "creator-websites",
    where: { identityKey: { equals: identityKey(householdId, platform, handle) } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  });

  return found.docs[0]?.websiteUrl ?? null;
}

/**
 * Remembers the website. A search result never replaces a website a
 * Household member entered.
 */
export async function rememberCreatorWebsite(
  req: PayloadRequest,
  {
    householdId,
    handle,
    websiteUrl,
    learnedFrom,
    platform = "instagram",
  }: {
    householdId: number | string;
    handle: string;
    websiteUrl: string;
    learnedFrom: "search" | "member";
    platform?: CreatorPlatform;
  },
): Promise<void> {
  const key = identityKey(householdId, platform, handle);
  const existing = await req.payload.find({
    collection: "creator-websites",
    where: { identityKey: { equals: key } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  });
  const current = existing.docs[0];

  if (current) {
    if (current.websiteUrl === websiteUrl || (current.learnedFrom === "member" && learnedFrom === "search")) {
      return;
    }
    await req.payload.update({
      collection: "creator-websites",
      id: current.id,
      data: { websiteUrl, learnedFrom },
      overrideAccess: true,
      req,
    });
    return;
  }

  await req.payload.create({
    collection: "creator-websites",
    data: {
      household: Number(householdId),
      platform,
      handle: normalizeHandle(handle),
      websiteUrl,
      learnedFrom,
      identityKey: key,
    },
    overrideAccess: true,
    req,
  });
}
