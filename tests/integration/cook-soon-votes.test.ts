import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { confirmCooking, undoCooking } from "../../src/recipes/cookings";
import { setCookSoonVote } from "../../src/recipes/cook-soon-votes";
import {
  getRecipe,
  saveSourceUrl,
  setRecipeJudgment,
  voteCookSoon,
} from "../../src/recipes/recipe-library";
import { searchRecipeLibrary } from "../../src/recipes/recipe-library-search";

await createPostgresTestDatabase("foodorio_curation_test");
process.env.PAYLOAD_SECRET = "ticket-43-integration-test-secret";

let payload: Payload;
let alex: TypedUser;
let sam: TypedUser;
let outsider: TypedUser;

const reqOf = (user: TypedUser) => createLocalReq({ user }, payload);
let urlCount = 0;
const newRecipe = async (user: TypedUser = alex) =>
  saveSourceUrl(await reqOf(user), `https://recipes.example/vote-${(urlCount += 1)}`);

async function login(username: string, password: string): Promise<TypedUser> {
  const result = await payload.login({
    collection: "product-accesses",
    data: { username, password },
  });

  if (!result.user) {
    throw new Error(`Expected ${username} to authenticate.`);
  }

  return result.user;
}

beforeAll(async () => {
  const [{ default: config }, { getPayload }] = await Promise.all([
    import("../../src/payload.config"),
    import("payload"),
  ]);

  payload = await getPayload({ config });
  await payload.create({
    collection: "users",
    data: { email: "operator@example.test", password: "operator-test-password" },
  });
  await provisionTrialHousehold(payload, {
    origin: "http://localhost:3000",
    accessKeys: { alex: "trial-access-alex", sam: "trial-access-sam" },
  });
  alex = await login("trial-member-alex-access", "trial-access-alex");
  sam = await login("trial-member-sam-access", "trial-access-sam");

  // A member of another Household.
  const household = await payload.create({
    collection: "households",
    data: { provisioningKey: "curation-other-household" },
  });
  const membership = await payload.create({
    collection: "household-memberships",
    data: {
      provisioningKey: "curation-other-robin",
      household: household.id,
      displayName: "Robin",
    },
  });
  await payload.create({
    collection: "product-accesses",
    data: {
      provisioningKey: "curation-other-robin-access",
      accessKey: "curation-other-robin-key",
      username: "other-robin-access",
      password: "other-access-robin",
      membership: membership.id,
    },
  });
  outsider = await login("other-robin-access", "other-access-robin");
});

afterAll(async () => {
  await payload?.destroy();
});

describe("Cook-soon votes", () => {
  it("gives each member one removable vote and shows who voted", async () => {
    const recipe = await newRecipe();

    await voteCookSoon(await reqOf(alex), recipe.id, true);
    // Repeating the vote does not add a second one.
    const once = await voteCookSoon(await reqOf(alex), recipe.id, true);

    expect(once.cookSoonVoters).toEqual(["Alex"]);
    expect(once.cookSoonVotedByMe).toBe(true);

    const forSam = await getRecipe(await reqOf(sam), recipe.id);
    expect(forSam.cookSoonVoters).toEqual(["Alex"]);
    expect(forSam.cookSoonVotedByMe).toBe(false);

    const both = await voteCookSoon(await reqOf(sam), recipe.id, true);
    expect(both.cookSoonVoters).toEqual(["Alex", "Sam"]);

    // Sam removes only Sam's vote.
    const afterRemoval = await voteCookSoon(await reqOf(sam), recipe.id, false);
    expect(afterRemoval.cookSoonVoters).toEqual(["Alex"]);
    expect(afterRemoval.cookSoonVotedByMe).toBe(false);
  });

  it("keeps votes inside the Household", async () => {
    const recipe = await newRecipe();
    await voteCookSoon(await reqOf(alex), recipe.id, true);

    await expect(
      setCookSoonVote(await reqOf(outsider), recipe.id, true),
    ).rejects.toThrow();

    const outsiderVotes = await payload.find({
      collection: "cook-soon-votes",
      user: outsider,
      overrideAccess: false,
    });
    expect(outsiderVotes.docs).toHaveLength(0);

    // A member cannot create a vote in another member's name.
    const samMembership = await payload.find({
      collection: "household-memberships",
      where: { displayName: { equals: "Sam" } },
    });
    const forged = await payload.create({
      collection: "cook-soon-votes",
      data: {
        household: Number(relationshipOf(recipe.household)),
        membership: samMembership.docs[0].id,
        recipe: recipe.id,
      },
      user: alex,
      overrideAccess: false,
    });
    const alexMembership = await payload.find({
      collection: "household-memberships",
      where: { displayName: { equals: "Alex" } },
    });
    expect(relationshipOf(forged.membership)).toBe(alexMembership.docs[0].id);
  });

  it("orders the Try queue by Matches, then votes, then newest", async () => {
    const plain = await newRecipe();
    const oneVote = await newRecipe();
    const match = await newRecipe();
    const newestPlain = await newRecipe();

    await voteCookSoon(await reqOf(sam), oneVote.id, true);
    await voteCookSoon(await reqOf(alex), match.id, true);
    await voteCookSoon(await reqOf(sam), match.id, true);

    const result = await searchRecipeLibrary(await reqOf(alex), { view: "try" });
    const order = result.recipes
      .map(({ id }) => id)
      .filter((id) => [plain.id, oneVote.id, match.id, newestPlain.id].includes(id));

    expect(order).toEqual([match.id, oneVote.id, newestPlain.id, plain.id]);

    const cookSoon = await searchRecipeLibrary(await reqOf(alex), {
      view: "all",
      cookSoon: true,
    });
    const ids = cookSoon.recipes.map(({ id }) => id);
    expect(ids).toContain(match.id);
    expect(ids).toContain(oneVote.id);
    expect(ids).not.toContain(plain.id);
    expect(ids.indexOf(match.id)).toBeLessThan(ids.indexOf(oneVote.id));
    expect(cookSoon.facets.cookSoon).toBe(cookSoon.totalCount);

    // An explicit sort still wins.
    const newest = await searchRecipeLibrary(await reqOf(alex), {
      view: "try",
      sort: "newest",
    });
    expect(newest.recipes[0].id).toBe(newestPlain.id);
  });

  it("ends the votes with a Cooking and restores them on Undo", async () => {
    const recipe = await newRecipe();
    await voteCookSoon(await reqOf(alex), recipe.id, true);
    await voteCookSoon(await reqOf(sam), recipe.id, true);

    const cooking = await confirmCooking(await reqOf(sam), recipe.id, "Europe/Berlin");
    expect((await getRecipe(await reqOf(alex), recipe.id)).cookSoonVoters).toEqual([]);

    await undoCooking(await reqOf(sam), recipe.id, cooking.undoToken);
    expect((await getRecipe(await reqOf(alex), recipe.id)).cookSoonVoters).toEqual([
      "Alex",
      "Sam",
    ]);

    // A cooked Recipe can be wanted again.
    await confirmCooking(await reqOf(alex), recipe.id, "Europe/Berlin");
    const again = await voteCookSoon(await reqOf(alex), recipe.id, true);
    expect(again.cookSoonVoters).toEqual(["Alex"]);
    expect(again.inTryQueue).toBe(false);
  });

  it("removes the votes when the Recipe is discarded and refuses new ones", async () => {
    const recipe = await newRecipe();
    await voteCookSoon(await reqOf(alex), recipe.id, true);
    await setRecipeJudgment(await reqOf(sam), recipe.id, "discarded");

    expect((await getRecipe(await reqOf(alex), recipe.id)).cookSoonVoters).toEqual([]);
    await expect(
      setCookSoonVote(await reqOf(alex), recipe.id, true),
    ).rejects.toThrow("Discarded");

    await setRecipeJudgment(await reqOf(sam), recipe.id, "neutral");
    expect((await getRecipe(await reqOf(alex), recipe.id)).cookSoonVoters).toEqual([]);
  });
});

function relationshipOf(value: number | { id: number }): number {
  return typeof value === "object" ? value.id : value;
}
