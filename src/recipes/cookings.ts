import {
  createHash,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { type PayloadRequest } from "payload";

import {
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";
import type { Cooking, Recipe } from "../payload-types";
import { endCookSoonVotes, restoreCookSoonVotes } from "./cook-soon-votes";
import { linkCookingToPlan, unlinkCookingFromPlan } from "./meal-plan";
import { planDateToStored, todayInTimeZone } from "./plan-dates";
import { withRecipeLifecycleTransaction } from "./transactions";
import { memberMessage } from "../i18n/server-messages";

const COOKING_UNDO_WINDOW_MS = 5 * 60 * 1000;
const UNDO_UNAVAILABLE_MESSAGE = memberMessage("cooking.undoUnavailable");

type CookingUndoTokenPayload = {
  cookingId: number;
  issuedAt: number;
  nonce: string;
  priorInTryQueue: boolean;
};

export type ConfirmCookingResult = Cooking & { undoToken: string };

function createCookingUndoToken(
  cookingId: number,
  priorInTryQueue: boolean,
): string {
  const payload: CookingUndoTokenPayload = {
    cookingId,
    issuedAt: Date.now(),
    nonce: randomUUID(),
    priorInTryQueue,
  };

  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function hashCookingUndoToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function cookingUndoTokenMatches(storedHash: string, token: string): boolean {
  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(hashCookingUndoToken(token), "hex");

  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function parseCookingUndoToken(token: string): CookingUndoTokenPayload {
  try {
    const parsed = JSON.parse(
      Buffer.from(token, "base64url").toString("utf8"),
    ) as Partial<CookingUndoTokenPayload>;

    if (
      typeof parsed.cookingId !== "number" ||
      typeof parsed.issuedAt !== "number" ||
      typeof parsed.nonce !== "string" ||
      typeof parsed.priorInTryQueue !== "boolean" ||
      Date.now() - parsed.issuedAt > COOKING_UNDO_WINDOW_MS ||
      parsed.issuedAt > Date.now()
    ) {
      throw new Error(UNDO_UNAVAILABLE_MESSAGE);
    }

    return parsed as CookingUndoTokenPayload;
  } catch {
    throw new Error(UNDO_UNAVAILABLE_MESSAGE);
  }
}

/** Confirms a Cooking today, on the member's local date. */
export async function confirmCooking(
  req: PayloadRequest,
  recipeId: number,
  timeZone: string,
): Promise<ConfirmCookingResult> {
  return recordCooking(req, recipeId, { cookedOn: todayInTimeZone(timeZone) });
}

/**
 * Records a Cooking on a calendar date. It ends the Recipe's Cook-soon
 * votes and marks a Planned Recipe as cooked: the given one, or the
 * Recipe's uncooked Planned Recipe on that date.
 */
export async function recordCooking(
  req: PayloadRequest,
  recipeId: number,
  { cookedOn, plannedRecipeId }: { cookedOn: string; plannedRecipeId?: number },
): Promise<ConfirmCookingResult> {
  const active = await requireActiveHouseholdMembership(req);
  return withRecipeLifecycleTransaction(req, recipeId, async () => {
    const recipe = await req.payload.findByID({
      collection: "recipes",
      id: recipeId,
      depth: 0,
      overrideAccess: false,
      req,
    });
    const existingCookings = await req.payload.count({
      collection: "cookings",
      where: { recipe: { equals: recipe.id } },
      overrideAccess: false,
      req,
    });
    const cooking = await req.payload.create({
      collection: "cookings",
      data: {
        cookedOn: planDateToStored(cookedOn),
        household: Number(active.householdId),
        recipe: recipe.id,
      },
      depth: 0,
      overrideAccess: false,
      req,
    });
    await endCookSoonVotes(req, recipe.id, cooking.id);
    await linkCookingToPlan(
      req,
      { id: cooking.id, recipe: recipe.id, cookedOn: cooking.cookedOn },
      plannedRecipeId,
    );

    const undoToken = createCookingUndoToken(
      cooking.id,
      Boolean(recipe.inTryQueue),
    );

    await req.payload.update({
      collection: "recipes",
      id: recipe.id,
      data: {
        ...(existingCookings.totalDocs === 0 && recipe.inTryQueue
          ? { inTryQueue: false }
          : {}),
        pendingCookingUndoTokenHash: hashCookingUndoToken(undoToken),
      },
      context: {
        allowCookingUndoMutation: true,
        allowRecipeLifecycleMutation: true,
      },
      depth: 0,
      overrideAccess: false,
      req,
    });

    return { ...cooking, undoToken };
  });
}

export async function undoCooking(
  req: PayloadRequest,
  recipeId: number,
  undoToken: string,
): Promise<Recipe> {
  await requireActiveHouseholdMembership(req);
  return withRecipeLifecycleTransaction(req, recipeId, async () => {
    const recipe = await req.payload.findByID({
      collection: "recipes",
      context: { allowCookingUndoMutation: true },
      id: recipeId,
      depth: 0,
      overrideAccess: false,
      showHiddenFields: true,
      req,
    });
    const storedHash = recipe.pendingCookingUndoTokenHash;

    if (!storedHash || !cookingUndoTokenMatches(storedHash, undoToken)) {
      throw new Error(UNDO_UNAVAILABLE_MESSAGE);
    }

    const token = parseCookingUndoToken(undoToken);
    const cooking = await req.payload
      .findByID({
        collection: "cookings",
        id: token.cookingId,
        depth: 0,
        overrideAccess: false,
        req,
      })
      .catch(() => {
        throw new Error(UNDO_UNAVAILABLE_MESSAGE);
      });

    if (relationshipId(cooking.recipe) !== recipe.id) {
      throw new Error(UNDO_UNAVAILABLE_MESSAGE);
    }

    await restoreCookSoonVotes(req, cooking.id);
    await unlinkCookingFromPlan(req, cooking.id);
    await req.payload.delete({
      collection: "cookings",
      id: cooking.id,
      depth: 0,
      overrideAccess: false,
      req,
    });

    return req.payload.update({
      collection: "recipes",
      id: recipe.id,
      data: {
        inTryQueue: token.priorInTryQueue,
        pendingCookingUndoTokenHash: null,
      },
      context: {
        allowCookingUndoMutation: true,
        allowRecipeLifecycleMutation: true,
      },
      depth: 0,
      overrideAccess: false,
      req,
    });
  });
}
