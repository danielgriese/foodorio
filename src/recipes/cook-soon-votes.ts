import type { PayloadRequest, Where } from "payload";

import {
  relationshipId,
  requireActiveHouseholdMembership,
} from "../access/household-access";
import { withRecipeLifecycleTransaction } from "./transactions";

/**
 * Cook-soon votes: each Household member may say "I want us to cook this
 * soon" once per Recipe that is not discarded. A Recipe with votes from two
 * or more members is a Match. A Cooking ends the Recipe's votes; undoing
 * that Cooking brings them back; discarding the Recipe removes them.
 *
 * The Household is derived from the caller's membership, and a member only
 * ever gives or removes their own vote.
 */

export const MATCH_VOTE_COUNT = 2;

export type RecipeCookSoonVotes = {
  /** Display names of the members who voted, earliest vote first. */
  voters: string[];
  votedByMe: boolean;
  /** When the newest vote was given. */
  latestVoteAt: string | null;
};

export const NO_COOK_SOON_VOTES: RecipeCookSoonVotes = {
  voters: [],
  votedByMe: false,
  latestVoteAt: null,
};

export function isMatch(votes: Pick<RecipeCookSoonVotes, "voters">): boolean {
  return votes.voters.length >= MATCH_VOTE_COUNT;
}

/** The Recipe fields the client reads; see the virtual fields on Recipes. */
export function cookSoonFields(votes: RecipeCookSoonVotes | undefined) {
  return {
    cookSoonVoters: votes?.voters ?? [],
    cookSoonVotedByMe: votes?.votedByMe ?? false,
  };
}

/**
 * The current votes of the caller's Household, by Recipe id. Ended votes
 * and votes of former members do not count.
 */
export async function loadCookSoonVotes(
  req: PayloadRequest,
  recipeId?: number | string,
): Promise<Map<string, RecipeCookSoonVotes>> {
  const active = await requireActiveHouseholdMembership(req);
  const [votes, memberships] = await Promise.all([
    req.payload.find({
      collection: "cook-soon-votes",
      where: {
        and: [
          { endedByCooking: { exists: false } },
          ...(recipeId === undefined ? [] : [{ recipe: { equals: recipeId } }]),
        ],
      },
      sort: "createdAt",
      pagination: false,
      depth: 0,
      overrideAccess: false,
      req,
    }),
    req.payload.find({
      collection: "household-memberships",
      pagination: false,
      depth: 0,
      overrideAccess: false,
      req,
    }),
  ]);
  const names = new Map(
    memberships.docs
      .filter(({ endedAt }) => !endedAt)
      .map(({ id, displayName }) => [String(id), displayName]),
  );
  const byRecipe = new Map<string, RecipeCookSoonVotes>();

  for (const vote of votes.docs) {
    const membershipId = String(relationshipId(vote.membership));
    const name = names.get(membershipId);

    if (name === undefined) {
      continue;
    }

    const key = String(relationshipId(vote.recipe));
    const entry = byRecipe.get(key) ?? {
      voters: [],
      votedByMe: false,
      latestVoteAt: null,
    };

    entry.voters.push(name);
    entry.votedByMe ||= membershipId === String(active.membershipId);
    entry.latestVoteAt = vote.createdAt;
    byRecipe.set(key, entry);
  }

  return byRecipe;
}

/** Gives (`wanted`) or removes the caller's own vote. Safe to repeat. */
export async function setCookSoonVote(
  req: PayloadRequest,
  recipeId: number,
  wanted: boolean,
): Promise<void> {
  const active = await requireActiveHouseholdMembership(req);

  await withRecipeLifecycleTransaction(req, recipeId, async () => {
    // Reads the Recipe under the caller's access: another Household's
    // Recipe is not found.
    const recipe = await req.payload.findByID({
      collection: "recipes",
      id: recipeId,
      depth: 0,
      overrideAccess: false,
      req,
    });
    const own: Where = {
      and: [
        { recipe: { equals: recipe.id } },
        { membership: { equals: active.membershipId } },
      ],
    };
    const current = await req.payload.count({
      collection: "cook-soon-votes",
      where: { and: [own, { endedByCooking: { exists: false } }] },
      overrideAccess: false,
      req,
    });

    if (wanted && current.totalDocs > 0) {
      return;
    }

    // Also clears a vote an earlier Cooking ended, so a member holds at
    // most one vote per Recipe.
    await req.payload.delete({
      collection: "cook-soon-votes",
      where: own,
      depth: 0,
      overrideAccess: false,
      req,
    });

    if (wanted) {
      await req.payload.create({
        collection: "cook-soon-votes",
        data: {
          household: Number(active.householdId),
          membership: Number(active.membershipId),
          recipe: recipe.id,
        },
        depth: 0,
        overrideAccess: false,
        req,
      });
    }
  });
}

/** A Cooking fulfils the wish: it ends every current vote on the Recipe. */
export async function endCookSoonVotes(
  req: PayloadRequest,
  recipeId: number,
  cookingId: number,
): Promise<void> {
  await req.payload.update({
    collection: "cook-soon-votes",
    where: {
      and: [
        { recipe: { equals: recipeId } },
        { endedByCooking: { exists: false } },
      ],
    },
    data: { endedByCooking: cookingId },
    depth: 0,
    overrideAccess: false,
    req,
  });
}

/** Undoing a Cooking brings back the votes that Cooking ended. */
export async function restoreCookSoonVotes(
  req: PayloadRequest,
  cookingId: number,
): Promise<void> {
  await req.payload.update({
    collection: "cook-soon-votes",
    where: { endedByCooking: { equals: cookingId } },
    data: { endedByCooking: null },
    depth: 0,
    overrideAccess: false,
    req,
  });
}

/** Discarding a Recipe removes its votes for good. */
export async function removeCookSoonVotes(
  req: PayloadRequest,
  recipeId: number,
): Promise<void> {
  await req.payload.delete({
    collection: "cook-soon-votes",
    where: { recipe: { equals: recipeId } },
    depth: 0,
    overrideAccess: false,
    req,
  });
}
