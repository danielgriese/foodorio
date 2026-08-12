import {
  commitTransaction,
  initTransaction,
  killTransaction,
  type PayloadRequest,
} from "payload";

import { requireActiveHouseholdMembership } from "../access/household-access";
import type { Cooking } from "../payload-types";

function currentDateInTimeZone(timeZone: string): string {
  let parts: Intl.DateTimeFormatPart[];

  try {
    parts = new Intl.DateTimeFormat("en-US", {
      day: "2-digit",
      month: "2-digit",
      timeZone,
      year: "numeric",
    }).formatToParts();
  } catch {
    throw new Error("A valid time zone is required to confirm a Cooking.");
  }

  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;

  return `${value("year")}-${value("month")}-${value("day")}`;
}

export async function confirmCooking(
  req: PayloadRequest,
  recipeId: number,
  timeZone: string,
): Promise<Cooking> {
  const active = await requireActiveHouseholdMembership(req);
  const ownsTransaction = await initTransaction(req);

  try {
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
        cookedOn: `${currentDateInTimeZone(timeZone)}T00:00:00.000Z`,
        household: Number(active.householdId),
        recipe: recipe.id,
      },
      depth: 0,
      overrideAccess: false,
      req,
    });

    if (existingCookings.totalDocs === 0 && recipe.inTryQueue) {
      await req.payload.update({
        collection: "recipes",
        id: recipe.id,
        data: { inTryQueue: false },
        depth: 0,
        overrideAccess: false,
        req,
      });
    }

    if (ownsTransaction) {
      await commitTransaction(req);
    }

    return cooking;
  } catch (error) {
    await killTransaction(req);
    throw error;
  }
}
