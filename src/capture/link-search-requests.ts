import type { PayloadRequest } from "payload";

import {
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";
import type { CaptureDraft } from "../payload-types";
import { normalizeSourceUrl } from "../sources/source-url";
import { requireLinkFromText } from "./shared-url";
import { queueExtraction } from "./capture-drafts";
import { normalizeWebsiteInput, rememberCreatorWebsite } from "./creator-websites";
import { memberMessage } from "../i18n/server-messages";

/**
 * A Household member's answers to the follow-the-link search on a Capture
 * draft: pick one of the candidate pages, or enter the creator's website
 * (remembered for this creator). Both read again into the same draft.
 */
async function loadSearchableDraft(req: PayloadRequest, draftId: number): Promise<CaptureDraft> {
  await requireActiveHouseholdMembership(req);
  const draft = await req.payload.findByID({
    collection: "capture-drafts",
    id: draftId,
    depth: 0,
    overrideAccess: false,
    req,
  });

  if (draft.status === "processing") {
    throw new Error(memberMessage("capture.stillReading"));
  }

  if (draft.kind !== "url" || !draft.linkSearch?.state || !draft.linkSearch.caption) {
    throw new Error(memberMessage("linkSearch.noSearch"));
  }

  return draft;
}

async function rerun(
  req: PayloadRequest,
  draft: CaptureDraft,
  request: { rerun: "pick" | "search"; pickedUrl: string | null },
): Promise<CaptureDraft> {
  // The draft was loaded with the member's access; the search fields are
  // written only by Capture operations.
  const updated = await req.payload.update({
    collection: "capture-drafts",
    id: draft.id,
    data: {
      status: "processing",
      attempt: draft.attempt + 1,
      errorMessage: null,
      linkSearch: { ...draft.linkSearch, ...request },
    },
    depth: 0,
    overrideAccess: true,
    req,
  });

  await queueExtraction(req, updated);
  return updated;
}

/** "Is one of these the Recipe?": read the picked candidate into the draft. */
export async function pickCaptureCandidate(
  req: PayloadRequest,
  draftId: number,
  url: string,
): Promise<CaptureDraft> {
  const draft = await loadSearchableDraft(req, draftId);
  const picked = normalizeSourceUrl(requireLinkFromText(url));
  const candidate = (draft.linkSearch?.candidates ?? []).find(
    (item) => normalizeSourceUrl(item.url) === picked,
  );

  if (!candidate) {
    throw new Error(memberMessage("linkSearch.pickFoundPage"));
  }

  return rerun(req, draft, { rerun: "pick", pickedUrl: candidate.url });
}

/**
 * "Enter the website once": remembers the creator's website (or a recipe
 * page link) for this Household and searches there again.
 */
export async function searchCreatorWebsite(
  req: PayloadRequest,
  draftId: number,
  website: string,
): Promise<CaptureDraft> {
  const draft = await loadSearchableDraft(req, draftId);
  const handle = draft.linkSearch?.handle;

  if (!handle) {
    throw new Error(memberMessage("linkSearch.creatorUnknown"));
  }

  const enteredUrl = normalizeWebsiteInput(website);
  // Remember the site, not a recipe link: later Captures from this creator
  // search the site for their own dish.
  await rememberCreatorWebsite(req, {
    householdId: relationshipId(draft.household as number | { id: number }),
    handle,
    websiteUrl: `${new URL(enteredUrl).origin}/`,
    learnedFrom: "member",
  });

  return rerun(req, draft, { rerun: "search", pickedUrl: enteredUrl });
}
