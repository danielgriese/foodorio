import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { planRecipe } from "../../src/recipes/meal-plan";
import { quickPicks } from "../../src/recipes/quick-picks";
import {
  saveSourceUrl,
  setRecipeJudgment,
  voteCookSoon,
} from "../../src/recipes/recipe-library";

await createPostgresTestDatabase("foodorio_curation_test");
process.env.PAYLOAD_SECRET = "ticket-43-picks-integration-test-secret";

let payload: Payload;
let alex: TypedUser;
let sam: TypedUser;

const reqOf = (user: TypedUser) => createLocalReq({ user }, payload);
let urlCount = 0;
const newRecipe = async (user: TypedUser) =>
  saveSourceUrl(await reqOf(user), `https://recipes.example/pick-${(urlCount += 1)}`);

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

  const login = async (name: string) => {
    const result = await payload.login({
      collection: "product-accesses",
      data: {
        username: `trial-member-${name}-access`,
        password: `trial-access-${name}`,
      },
    });

    if (!result.user) throw new Error(`Expected ${name} to authenticate.`);
    return result.user;
  };

  alex = await login("alex");
  sam = await login("sam");
});

afterAll(async () => {
  await payload?.destroy();
});

describe("Quick picks", () => {
  it("shows the other member's votes first and leaves answered Recipes out", async () => {
    const mine = await newRecipe(sam);
    const samWants = await newRecipe(alex);
    const samWantsToo = await newRecipe(alex);
    const alexVoted = await newRecipe(sam);
    const discarded = await newRecipe(sam);
    const plannedRecipe = await newRecipe(sam);
    const skipped = await newRecipe(sam);
    const fromSam = await newRecipe(sam);

    await voteCookSoon(await reqOf(sam), samWants.id, true);
    await voteCookSoon(await reqOf(sam), samWantsToo.id, true);
    await voteCookSoon(await reqOf(alex), alexVoted.id, true);
    await voteCookSoon(await reqOf(sam), plannedRecipe.id, true);
    await setRecipeJudgment(await reqOf(alex), discarded.id, "discarded");
    await planRecipe(
      await reqOf(sam),
      plannedRecipe.id,
      new Date().toISOString().slice(0, 10),
    );

    const deck = await quickPicks(await reqOf(alex), { exclude: [skipped.id] });
    const ids = deck.map(({ id }) => id);

    // Newest vote first among the Recipes Sam wants.
    expect(ids.slice(0, 2)).toEqual([samWantsToo.id, samWants.id]);
    expect(deck[0].cookSoonVoters).toEqual(["Sam"]);
    expect(deck[0].cookSoonVotedByMe).toBe(false);
    expect(ids).toContain(mine.id);
    expect(ids).toContain(fromSam.id);
    expect(ids).not.toContain(alexVoted.id);
    expect(ids).not.toContain(discarded.id);
    expect(ids).not.toContain(plannedRecipe.id);
    expect(ids).not.toContain(skipped.id);
    expect(deck[0]).not.toHaveProperty("addedBy");

    // Recipes another member added recently come before the random rest.
    expect(ids.indexOf(fromSam.id)).toBeLessThan(ids.indexOf(samWants.id) + 3);

    const short = await quickPicks(await reqOf(alex), { limit: 1 });
    expect(short.map(({ id }) => id)).toEqual([samWantsToo.id]);
  });
});
