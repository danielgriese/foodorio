import type { PayloadRequest } from "payload";

import { relationshipId, requireActiveHouseholdMembership } from "../access/household-access";
import type { RecipeExtraction } from "../extraction";
import {
  defaultVideoReaderDeps,
  knownRecipeText,
  mergeVideoRead,
  readRecipeFromVideo,
  type VideoReaderDeps,
} from "../extraction/video-reader";
import { videoReadDecision, VIDEO_READ_SKIP_MESSAGES } from "../extraction/video-read-rule";
import type { Source } from "../payload-types";
import { recipeContentFromDoc } from "../collections/fields/recipe-content-fields";
import {
  captureRecipeSource,
  loadDraftForExtraction,
  withLockedDraft,
  type CaptureSubmission,
} from "./capture-drafts";
import { memberMessage } from "../i18n/server-messages";

/**
 * Reading a Recipe from the Stored video, in the Capture:
 * - `readCaptureVideo`: the Capture workflow's optional step, after the
 *   Stored video exists and before the draft is marked ready.
 * - `readRecipeVideo`: "Read from video" on an existing Recipe. It starts
 *   a Capture of the Instagram post (the existing review path); that
 *   Capture's step reads the video. The Recipe changes only on confirm.
 */
export type CaptureVideoReadOutcome =
  | "read"
  | "nothingFound"
  | "failed"
  | "skipped"
  | "stale";

export const VIDEO_NOTHING_FOUND_WARNING =
  memberMessage("video.nothingFound");

async function sourceByUrl(req: PayloadRequest, householdId: number, normalizedUrl: string) {
  const sources = await req.payload.find({
    collection: "sources",
    where: {
      and: [{ household: { equals: householdId } }, { normalizedUrl: { equals: normalizedUrl } }],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  });
  return sources.docs[0] ?? null;
}

/** Marks (or clears) the read on the draft and on its Source, when that exists. */
async function writeReadAt(
  req: PayloadRequest,
  draftId: number,
  source: Pick<Source, "id"> | null,
  videoReadAt: string | null,
) {
  // Not bound to the attempt: a newer attempt must see a cleared mark too.
  await withLockedDraft(req, draftId, () =>
    req.payload.update({
      collection: "capture-drafts",
      id: draftId,
      data: { videoReadAt },
      depth: 0,
      overrideAccess: true,
      req,
    }),
  );

  if (source) {
    await req.payload.update({
      collection: "sources",
      id: source.id,
      data: { videoReadAt },
      depth: 0,
      overrideAccess: true,
      req,
    });
  }
}

/**
 * The Capture's video read. Reads only when `videoReadDecision` says so
 * (Stored video, at most 3 minutes, no ingredients or no steps, not read
 * before). Marks the read before the model call, so one Source is read
 * once even when the step dies mid-call; a failed call clears the mark,
 * so a later "Read from video" may try again. Merges a found Recipe into
 * the caption result (`mergeVideoRead`). Never throws: on any failure the
 * draft continues with the caption result.
 */
export async function readCaptureVideo(
  req: PayloadRequest,
  draftId: number,
  attempt: number,
  extraction: RecipeExtraction,
  deps: VideoReaderDeps = defaultVideoReaderDeps(),
): Promise<{ outcome: CaptureVideoReadOutcome; extraction: RecipeExtraction }> {
  let marked: { source: Source | null } | null = null;

  try {
    const draft = await loadDraftForExtraction(req, draftId, attempt);

    if (!draft) {
      return { outcome: "stale", extraction };
    }

    const source = draft.normalizedUrl
      ? await sourceByUrl(req, Number(relationshipId(draft.household)), draft.normalizedUrl)
      : null;
    const decision = videoReadDecision({
      configured: deps.configured,
      video: draft,
      content: extraction.content,
      readAt: draft.videoReadAt ?? source?.videoReadAt,
    });

    if (!decision.read || !draft.videoUrl) {
      return { outcome: "skipped", extraction };
    }

    await writeReadAt(req, draftId, source, new Date().toISOString());
    marked = { source };

    const read = await readRecipeFromVideo(
      {
        url: draft.videoUrl,
        bytes: draft.videoBytes ?? null,
        durationSeconds: draft.videoDurationSeconds ?? null,
      },
      {
        caption: extraction.followUp?.caption ?? extraction.content.description,
        knownText: knownRecipeText(extraction.content),
      },
      deps,
    );

    switch (read.status) {
      case "found":
        return {
          outcome: "read",
          extraction: mergeVideoRead(extraction, read.recipe, {
            placeholderTitles: [hostTitle(draft.normalizedUrl)].filter(
              (title): title is string => Boolean(title),
            ),
          }),
        };
      case "nothingFound":
        return {
          outcome: "nothingFound",
          extraction: {
            ...extraction,
            warnings: [...new Set([...extraction.warnings, VIDEO_NOTHING_FOUND_WARNING])],
          },
        };
      default:
        await writeReadAt(req, draftId, marked.source, null);
        return { outcome: "failed", extraction };
    }
  } catch (error) {
    req.payload.logger.warn({ msg: `Video read step failed for Capture draft ${draftId}.`, err: error });
    if (marked) {
      await writeReadAt(req, draftId, marked.source, null).catch(() => undefined);
    }
    return { outcome: "failed", extraction };
  }
}

function hostTitle(normalizedUrl: string | null | undefined): string | null {
  try {
    return normalizedUrl ? new URL(normalizedUrl).hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}

/**
 * "Read from video" on an existing Recipe with a Stored video and little
 * content: starts a Capture of the Source that holds the video (the
 * Instagram post), whose workflow reads the video into a review draft.
 * Throws a member-readable message when `videoReadDecision` says no.
 */
export async function readRecipeVideo(
  req: PayloadRequest,
  recipeId: number,
  { configured = defaultVideoReaderDeps().configured }: { configured?: boolean } = {},
): Promise<CaptureSubmission> {
  await requireActiveHouseholdMembership(req);
  const recipe = await req.payload.findByID({
    collection: "recipes",
    id: recipeId,
    depth: 0,
    overrideAccess: false,
    req,
  });
  const ids = [recipe.source, ...(recipe.alsoSeenOn ?? [])].map((value) =>
    Number(relationshipId(value)),
  );
  const sources = await req.payload.find({
    collection: "sources",
    where: { id: { in: ids } },
    limit: 20,
    depth: 0,
    overrideAccess: false,
    req,
  });
  const withVideo = ids
    .map((id) => sources.docs.find((source) => source.id === id))
    .find((source) => source?.videoUrl && source.normalizedUrl);
  const decision = videoReadDecision({
    configured,
    video: withVideo ?? null,
    content: recipeContentFromDoc(recipe),
    readAt: withVideo?.videoReadAt,
  });

  if (!decision.read || !withVideo) {
    throw new Error(VIDEO_READ_SKIP_MESSAGES[decision.read ? "noVideo" : decision.reason]);
  }

  return captureRecipeSource(req, recipe.id, { sourceId: withVideo.id });
}
