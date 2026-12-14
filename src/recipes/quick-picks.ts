import type { PayloadRequest } from "payload";

import {
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";
import type { Recipe } from "../payload-types";
import {
  cookSoonFields,
  loadCookSoonVotes,
  type RecipeCookSoonVotes,
} from "./cook-soon-votes";
import { loadNextPlannedDates } from "./meal-plan";
import { QUICK_PICKS_DECK_SIZE } from "./quick-picks-deck";

/**
 * Quick picks: a short deck of Recipes one Household member answers alone
 * with "Cook soon" or "Not now". The deck is built so members meet:
 *
 * 1. Recipes other members voted for (most votes, then newest vote), so a
 *    single answer can make a Match.
 * 2. A few Try queue Recipes another member added in the last two weeks.
 * 3. Random other Try queue Recipes, so forgotten Recipes come back.
 *
 * Left out: Recipes the member already voted for, Discarded Recipes,
 * Recipes with an open Planned Recipe, and the ids in `exclude` (the
 * device's recent "Not now" answers; the Household does not keep those).
 */

export { QUICK_PICKS_DECK_SIZE };
const NEW_RECIPE_DAYS = 14;
const NEW_RECIPE_SHARE = 4;

export type QuickPick = Omit<Recipe, "addedBy" | "tryQueueDiscoverySequence"> & {
  cookSoonVoters: string[];
  cookSoonVotedByMe: boolean;
  plannedOn: null;
};

function shuffled<T>(items: T[], random: () => number): T[] {
  const result = [...items];

  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }

  return result;
}

export async function quickPicks(
  req: PayloadRequest,
  {
    limit = QUICK_PICKS_DECK_SIZE,
    exclude = [],
    random = Math.random,
  }: { limit?: number | null; exclude?: number[] | null; random?: () => number } = {},
): Promise<QuickPick[]> {
  const active = await requireActiveHouseholdMembership(req);
  const [recipes, votes, planned] = await Promise.all([
    req.payload.find({
      collection: "recipes",
      where: { judgment: { not_equals: "discarded" } },
      pagination: false,
      depth: 0,
      overrideAccess: false,
      showHiddenFields: true,
      req,
    }),
    loadCookSoonVotes(req),
    loadNextPlannedDates(req),
  ]);
  const excluded = new Set(exclude ?? []);
  const open = recipes.docs
    .map((recipe) => ({ recipe, votes: votes.get(String(recipe.id)) }))
    .filter(
      ({ recipe, votes: current }) =>
        !excluded.has(recipe.id) &&
        !current?.votedByMe &&
        !planned.has(String(recipe.id)),
    );
  const size = Math.max(0, Math.min(limit ?? QUICK_PICKS_DECK_SIZE, 30));

  const wanted = open
    .filter(({ votes: current }) => current && current.voters.length > 0)
    .sort(
      (a, b) =>
        b.votes!.voters.length - a.votes!.voters.length ||
        (b.votes!.latestVoteAt ?? "").localeCompare(a.votes!.latestVoteAt ?? ""),
    );
  const untouched = open.filter(
    ({ recipe, votes: current }) => recipe.inTryQueue && !current?.voters.length,
  );
  const newSince = new Date(Date.now() - NEW_RECIPE_DAYS * 86_400_000).toISOString();
  const isNew = ({ recipe }: (typeof open)[number]) =>
    recipe.createdAt >= newSince &&
    String(relationshipId(recipe.addedBy)) !== String(active.membershipId);
  const fresh = untouched
    .filter(isNew)
    .sort((a, b) => b.recipe.createdAt.localeCompare(a.recipe.createdAt))
    .slice(0, NEW_RECIPE_SHARE);
  const freshIds = new Set(fresh.map(({ recipe }) => recipe.id));
  const rest = shuffled(
    untouched.filter(({ recipe }) => !freshIds.has(recipe.id)),
    random,
  );

  return [...wanted, ...fresh, ...rest].slice(0, size).map(toQuickPick);
}

function toQuickPick({
  recipe,
  votes,
}: {
  recipe: Recipe;
  votes: RecipeCookSoonVotes | undefined;
}): QuickPick {
  // Hidden attribution fields stay on the server.
  const visible: Partial<Recipe> = { ...recipe };
  delete visible.addedBy;
  delete visible.tryQueueDiscoverySequence;

  return {
    ...(visible as Omit<Recipe, "addedBy" | "tryQueueDiscoverySequence">),
    ...cookSoonFields(votes),
    plannedOn: null,
  };
}
