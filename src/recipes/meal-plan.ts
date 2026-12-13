import type { PayloadRequest } from "payload";

import {
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";
import type { PlannedRecipe } from "../payload-types";
import { type ConfirmCookingResult, recordCooking } from "./cookings";
import {
  addDays,
  planDateToStored,
  storedToPlanDate,
  todayInTimeZone,
} from "./plan-dates";
import { withRecipeLifecycleTransaction } from "./transactions";
import { memberMessage } from "../i18n/server-messages";

/**
 * The Household's Meal plan: Planned Recipes on calendar dates. A day may
 * hold several. Every active member may place, move, remove, and confirm
 * them; the Household is derived from the caller's membership. Changing
 * the plan never changes the Recipe, its Cook-soon votes, or its Cookings;
 * only confirming a Planned Recipe as cooked records a Cooking.
 */

async function findPlannedRecipe(
  req: PayloadRequest,
  plannedRecipeId: number,
): Promise<PlannedRecipe> {
  await requireActiveHouseholdMembership(req);

  // Read under the caller's access: another Household's plan is not found.
  return req.payload.findByID({
    collection: "planned-recipes",
    id: plannedRecipeId,
    depth: 0,
    overrideAccess: false,
    req,
  });
}

/** Places a Recipe on a date. Planning it twice on one date keeps one. */
export async function planRecipe(
  req: PayloadRequest,
  recipeId: number,
  date: string,
): Promise<PlannedRecipe> {
  const active = await requireActiveHouseholdMembership(req);
  const plannedOn = planDateToStored(date);

  return withRecipeLifecycleTransaction(req, recipeId, async () => {
    const recipe = await req.payload.findByID({
      collection: "recipes",
      id: recipeId,
      depth: 0,
      overrideAccess: false,
      req,
    });
    const existing = await req.payload.find({
      collection: "planned-recipes",
      where: {
        and: [
          { recipe: { equals: recipe.id } },
          { plannedOn: { equals: plannedOn } },
          { cooking: { exists: false } },
        ],
      },
      limit: 1,
      depth: 0,
      overrideAccess: false,
      req,
    });

    return (
      existing.docs[0] ??
      req.payload.create({
        collection: "planned-recipes",
        data: {
          household: Number(active.householdId),
          plannedOn,
          recipe: recipe.id,
        },
        depth: 0,
        overrideAccess: false,
        req,
      })
    );
  });
}

/** Moves a Planned Recipe that was not cooked yet to another date. */
export async function movePlannedRecipe(
  req: PayloadRequest,
  plannedRecipeId: number,
  date: string,
): Promise<PlannedRecipe> {
  const planned = await findPlannedRecipe(req, plannedRecipeId);

  if (planned.cooking) {
    throw new Error(memberMessage("plan.cookedCannotMove"));
  }

  return req.payload.update({
    collection: "planned-recipes",
    id: planned.id,
    data: { plannedOn: planDateToStored(date) },
    depth: 0,
    overrideAccess: false,
    req,
  });
}

/** Takes a Planned Recipe out of the plan. A recorded Cooking stays. */
export async function removePlannedRecipe(
  req: PayloadRequest,
  plannedRecipeId: number,
): Promise<boolean> {
  const planned = await findPlannedRecipe(req, plannedRecipeId);

  await req.payload.delete({
    collection: "planned-recipes",
    id: planned.id,
    depth: 0,
    overrideAccess: false,
    req,
  });

  return true;
}

/**
 * "Cooked it": records a Cooking on the planned date and keeps the Planned
 * Recipe in the plan as cooked. Only today's and past Planned Recipes can
 * be confirmed; `timeZone` says what today is for the member.
 */
export async function confirmPlannedCooking(
  req: PayloadRequest,
  plannedRecipeId: number,
  timeZone: string,
): Promise<ConfirmCookingResult> {
  const planned = await findPlannedRecipe(req, plannedRecipeId);
  const date = storedToPlanDate(planned.plannedOn);

  if (date > todayInTimeZone(timeZone)) {
    throw new Error(memberMessage("plan.cookBeforeDate"));
  }

  return recordCooking(req, Number(relationshipId(planned.recipe)), {
    cookedOn: date,
    plannedRecipeId: planned.id,
  });
}

/**
 * Called inside a Cooking's transaction: marks a Planned Recipe as cooked.
 * With `plannedRecipeId` that one; otherwise the Recipe's uncooked Planned
 * Recipe on the Cooking's date, if there is one.
 */
export async function linkCookingToPlan(
  req: PayloadRequest,
  cooking: { id: number; recipe: number; cookedOn: string },
  plannedRecipeId?: number,
): Promise<void> {
  const planned = await req.payload.find({
    collection: "planned-recipes",
    where: {
      and: [
        { recipe: { equals: cooking.recipe } },
        { cooking: { exists: false } },
        plannedRecipeId === undefined
          ? { plannedOn: { equals: cooking.cookedOn } }
          : { id: { equals: plannedRecipeId } },
      ],
    },
    limit: 1,
    depth: 0,
    overrideAccess: false,
    req,
  });
  const target = planned.docs[0];

  if (!target) {
    if (plannedRecipeId !== undefined) {
      throw new Error(memberMessage("plan.alreadyCooked"));
    }

    return;
  }

  await req.payload.update({
    collection: "planned-recipes",
    id: target.id,
    data: { cooking: cooking.id },
    depth: 0,
    overrideAccess: false,
    req,
  });
}

/** Undoing a Cooking makes its Planned Recipe uncooked again. */
export async function unlinkCookingFromPlan(
  req: PayloadRequest,
  cookingId: number,
): Promise<void> {
  await req.payload.update({
    collection: "planned-recipes",
    where: { cooking: { equals: cookingId } },
    data: { cooking: null },
    depth: 0,
    overrideAccess: false,
    req,
  });
}

/** Discarding a Recipe takes its uncooked Planned Recipes out of the plan. */
export async function removeUncookedPlans(
  req: PayloadRequest,
  recipeId: number,
): Promise<void> {
  await req.payload.delete({
    collection: "planned-recipes",
    where: {
      and: [{ recipe: { equals: recipeId } }, { cooking: { exists: false } }],
    },
    depth: 0,
    overrideAccess: false,
    req,
  });
}

/**
 * The next date each Recipe is planned for and not cooked yet, by Recipe
 * id. Dates before yesterday (UTC) are left out, so a member in any time
 * zone still gets today's plan; the client hides a date before its today.
 */
export async function loadNextPlannedDates(
  req: PayloadRequest,
  recipeId?: number | string,
): Promise<Map<string, string>> {
  await requireActiveHouseholdMembership(req);

  const from = addDays(new Date().toISOString().slice(0, 10), -1);
  const planned = await req.payload.find({
    collection: "planned-recipes",
    where: {
      and: [
        { cooking: { exists: false } },
        { plannedOn: { greater_than_equal: planDateToStored(from) } },
        ...(recipeId === undefined ? [] : [{ recipe: { equals: recipeId } }]),
      ],
    },
    sort: "-plannedOn",
    pagination: false,
    depth: 0,
    overrideAccess: false,
    req,
  });

  // Sorted latest first, so the earliest date is written last and wins.
  return new Map(
    planned.docs.map(({ recipe, plannedOn }) => [
      String(relationshipId(recipe)),
      plannedOn,
    ]),
  );
}
