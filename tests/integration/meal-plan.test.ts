import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { confirmCooking, undoCooking } from "../../src/recipes/cookings";
import {
  confirmPlannedCooking,
  movePlannedRecipe,
  planRecipe,
  removePlannedRecipe,
} from "../../src/recipes/meal-plan";
import { addDays, isPlanDate, weekStart } from "../../src/recipes/plan-dates";
import { searchRecipeLibrary } from "../../src/recipes/recipe-library-search";
import {
  getRecipe,
  saveSourceUrl,
  setRecipeJudgment,
  voteCookSoon,
} from "../../src/recipes/recipe-library";

await createPostgresTestDatabase("foodorio_curation_test");
process.env.PAYLOAD_SECRET = "ticket-43-plan-integration-test-secret";

let payload: Payload;
let alex: TypedUser;
let sam: TypedUser;
let outsider: TypedUser;

const TIME_ZONE = "Europe/Berlin";
const today = () => new Date().toISOString().slice(0, 10);
const reqOf = (user: TypedUser) => createLocalReq({ user }, payload);
let urlCount = 0;
const newRecipe = async (user: TypedUser = alex) =>
  saveSourceUrl(await reqOf(user), `https://recipes.example/plan-${(urlCount += 1)}`);
const planOf = async (user: TypedUser) =>
  (
    await payload.find({
      collection: "planned-recipes",
      user,
      overrideAccess: false,
      pagination: false,
      depth: 0,
    })
  ).docs;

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

  const household = await payload.create({
    collection: "households",
    data: { provisioningKey: "plan-other-household" },
  });
  const membership = await payload.create({
    collection: "household-memberships",
    data: {
      provisioningKey: "plan-other-robin",
      household: household.id,
      displayName: "Robin",
    },
  });
  await payload.create({
    collection: "product-accesses",
    data: {
      provisioningKey: "plan-other-robin-access",
      accessKey: "plan-other-robin-key",
      username: "plan-other-robin-access",
      password: "plan-other-access-robin",
      membership: membership.id,
    },
  });
  outsider = await login("plan-other-robin-access", "plan-other-access-robin");
});

afterAll(async () => {
  await payload?.destroy();
});

describe("plan dates", () => {
  it("accepts only real calendar dates and finds the Monday", () => {
    expect(isPlanDate("2026-12-15")).toBe(true);
    expect(isPlanDate("2026-02-30")).toBe(false);
    expect(isPlanDate("15.12.2026")).toBe(false);
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // a Sunday
    expect(weekStart("2026-12-14")).toBe("2026-12-14"); // a Monday
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("Meal plan", () => {
  it("lets any member plan, move, and remove; several Recipes share a day", async () => {
    const first = await newRecipe();
    const second = await newRecipe(sam);
    const day = addDays(today(), 2);

    const planned = await planRecipe(await reqOf(alex), first.id, day);
    await planRecipe(await reqOf(sam), second.id, day);
    // Planning the same Recipe on the same date twice keeps one.
    const again = await planRecipe(await reqOf(sam), first.id, day);

    expect(again.id).toBe(planned.id);
    expect(planned.plannedOn).toBe(`${day}T00:00:00.000Z`);
    expect(
      (await planOf(sam)).filter(({ plannedOn }) => plannedOn.startsWith(day)),
    ).toHaveLength(2);
    expect((await getRecipe(await reqOf(sam), first.id)).plannedOn).toBe(
      `${day}T00:00:00.000Z`,
    );

    // The other member moves it, then removes it.
    const later = addDays(day, 3);
    const moved = await movePlannedRecipe(await reqOf(sam), planned.id, later);
    expect(moved.plannedOn).toBe(`${later}T00:00:00.000Z`);

    await removePlannedRecipe(await reqOf(sam), planned.id);
    expect((await getRecipe(await reqOf(alex), first.id)).plannedOn).toBeNull();
    // The Recipe itself is untouched.
    expect((await getRecipe(await reqOf(alex), first.id)).inTryQueue).toBe(true);

    await expect(
      planRecipe(await reqOf(alex), first.id, "next tuesday"),
    ).rejects.toThrow("calendar date");
  });

  it("keeps the plan inside the Household", async () => {
    const recipe = await newRecipe();
    const planned = await planRecipe(await reqOf(alex), recipe.id, today());

    expect(await planOf(outsider)).toHaveLength(0);
    await expect(planRecipe(await reqOf(outsider), recipe.id, today())).rejects.toThrow();
    await expect(
      movePlannedRecipe(await reqOf(outsider), planned.id, addDays(today(), 1)),
    ).rejects.toThrow();
    await expect(
      removePlannedRecipe(await reqOf(outsider), planned.id),
    ).rejects.toThrow();
    await expect(
      confirmPlannedCooking(await reqOf(outsider), planned.id, TIME_ZONE),
    ).rejects.toThrow();
    expect((await planOf(alex)).some(({ id }) => id === planned.id)).toBe(true);
  });

  it("records a Cooking on the planned date and keeps the Planned Recipe as cooked", async () => {
    const recipe = await newRecipe();
    await voteCookSoon(await reqOf(alex), recipe.id, true);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-08-11T10:00:00.000Z"));
    const planned = await planRecipe(await reqOf(alex), recipe.id, "2026-08-11");
    // Sam confirms it one day later.
    vi.setSystemTime(new Date("2026-08-12T10:00:00.000Z"));
    const cooking = await confirmPlannedCooking(
      await reqOf(sam),
      planned.id,
      TIME_ZONE,
    ).catch((error) => {
      vi.useRealTimers();
      throw error;
    });

    expect(cooking.cookedOn).toBe("2026-08-11T00:00:00.000Z");

    const cooked = (await planOf(alex)).find(({ id }) => id === planned.id);
    expect(cooked?.cooking).toBe(cooking.id);

    const after = await getRecipe(await reqOf(alex), recipe.id);
    expect(after.inTryQueue).toBe(false);
    expect(after.cookSoonVoters).toEqual([]);

    await expect(
      confirmPlannedCooking(await reqOf(alex), planned.id, TIME_ZONE),
    ).rejects.toThrow("already cooked");
    await expect(
      movePlannedRecipe(await reqOf(alex), planned.id, "2026-08-20"),
    ).rejects.toThrow("cooked");

    // Undo makes the Planned Recipe uncooked and restores the vote.
    await undoCooking(await reqOf(sam), recipe.id, cooking.undoToken).finally(() =>
      vi.useRealTimers(),
    );
    const undone = (await planOf(alex)).find(({ id }) => id === planned.id);
    expect(undone?.cooking ?? null).toBeNull();
    const restored = await getRecipe(await reqOf(alex), recipe.id);
    expect(restored.inTryQueue).toBe(true);
    expect(restored.cookSoonVoters).toEqual(["Alex"]);
  });

  it("does not confirm a Planned Recipe before its date", async () => {
    const recipe = await newRecipe();
    const planned = await planRecipe(await reqOf(alex), recipe.id, addDays(today(), 3));

    await expect(
      confirmPlannedCooking(await reqOf(alex), planned.id, TIME_ZONE),
    ).rejects.toThrow("before its date");
  });

  it("marks today's Planned Recipe as cooked when a Cooking is confirmed on the Recipe", async () => {
    const recipe = await newRecipe();

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-01T10:00:00.000Z"));
    const todayPlan = await planRecipe(await reqOf(alex), recipe.id, "2026-09-01");
    const laterPlan = await planRecipe(await reqOf(alex), recipe.id, "2026-09-05");
    const cooking = await confirmCooking(await reqOf(sam), recipe.id, TIME_ZONE).finally(
      () => vi.useRealTimers(),
    );

    const plan = await planOf(alex);
    expect(plan.find(({ id }) => id === todayPlan.id)?.cooking).toBe(cooking.id);
    expect(plan.find(({ id }) => id === laterPlan.id)?.cooking ?? null).toBeNull();
  });

  it("drops uncooked Planned Recipes of a discarded Recipe and refuses new ones", async () => {
    const recipe = await newRecipe();
    const planned = await planRecipe(await reqOf(alex), recipe.id, addDays(today(), 1));

    await setRecipeJudgment(await reqOf(sam), recipe.id, "discarded");

    expect((await planOf(alex)).some(({ id }) => id === planned.id)).toBe(false);
    await expect(
      planRecipe(await reqOf(alex), recipe.id, addDays(today(), 1)),
    ).rejects.toThrow("Discarded");
  });

  it("finds the Recipes planned for one date through the library search", async () => {
    const tonight = await newRecipe();
    const tomorrow = await newRecipe();
    await planRecipe(await reqOf(alex), tonight.id, today());
    await planRecipe(await reqOf(sam), tomorrow.id, addDays(today(), 1));

    const result = await searchRecipeLibrary(await reqOf(sam), {
      view: "all",
      plannedOn: today(),
    });
    const ids = result.recipes.map(({ id }) => id);

    expect(ids).toContain(tonight.id);
    expect(ids).not.toContain(tomorrow.id);
    expect(result.recipes.find(({ id }) => id === tonight.id)?.cookSoonVoters).toEqual([]);
  });
});
