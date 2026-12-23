import { createLocalReq, type Payload, type PayloadRequest, type TypedUser } from "payload";

import { syncIngredientCatalog } from "../ingredients/catalog";
import { recordCooking } from "../recipes/cookings";
import { setCookSoonVote } from "../recipes/cook-soon-votes";
import { planRecipe } from "../recipes/meal-plan";
import { addDays } from "../recipes/plan-dates";
import { normalizeRecipeContent } from "../recipes/recipe-content";
import { setRecipeJudgment } from "../recipes/recipe-library";
import { recipeContentData } from "../collections/fields/recipe-content-fields";

import { DEMO_IMAGES } from "./demo-images";
import { DEMO_FOLDERS, DEMO_RECIPES, type DemoMember, type DemoRecipe } from "./demo-recipes";

const DEMO_HOUSEHOLD_KEY = "demo-household";

/**
 * The demo members. Their access keys are fixed, local-only test values, so
 * the access links stay the same in every database the seed runs on.
 */
export const DEMO_MEMBERS: Record<
  DemoMember,
  { displayName: string; language: "de" | "en"; provisioningKey: string; accessKey: string }
> = {
  lena: {
    displayName: "Lena",
    language: "de",
    provisioningKey: "demo-member-lena",
    accessKey: "demo-household-lena-local",
  },
  tom: {
    displayName: "Tom",
    language: "en",
    provisioningKey: "demo-member-tom",
    accessKey: "demo-household-tom-local",
  },
};

/** Collections that hold demo Household records, in a safe delete order. */
const HOUSEHOLD_COLLECTIONS = [
  "wine-notes",
  "wine-bottles",
  "wine-purchases",
  "wines",
  "wine-shops",
  "planned-recipes",
  "cook-soon-votes",
  "cookings",
  "recipe-translations",
  "capture-drafts",
  "recipes",
  "source-snapshots",
  "creator-websites",
  "sources",
  "recipe-folders",
] as const;

export type SeedDemoHouseholdResult = {
  householdId: number;
  recipes: number;
  cookings: number;
  votes: number;
  planned: number;
  accessUrls: { displayName: string; url: string }[];
};

/** Throws unless the database is on this machine. The seed deletes data. */
export function assertLocalDatabase(databaseUrl: string | undefined): void {
  let host: string;

  try {
    host = new URL(databaseUrl ?? "").hostname;
  } catch {
    throw new Error("DATABASE_URL is missing or not a URL.");
  }

  if (!["localhost", "127.0.0.1", "[::1]", "::1"].includes(host)) {
    throw new Error(
      `The demo seed only runs against a local database, not "${host}".`,
    );
  }
}

async function findByKey(
  payload: Payload,
  collection: "households" | "household-memberships" | "product-accesses",
  provisioningKey: string,
) {
  const result = await payload.find({
    collection,
    where: { provisioningKey: { equals: provisioningKey } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    showHiddenFields: true,
  });

  return result.docs[0];
}

async function ensureHousehold(payload: Payload): Promise<number> {
  const existing = await findByKey(payload, "households", DEMO_HOUSEHOLD_KEY);
  const household = existing
    ? await payload.update({
        collection: "households",
        id: existing.id,
        data: { lastTryQueueDiscoverySequence: 0 },
        overrideAccess: true,
      })
    : await payload.create({
        collection: "households",
        data: { provisioningKey: DEMO_HOUSEHOLD_KEY },
        overrideAccess: true,
      });

  return household.id;
}

async function ensureMember(
  payload: Payload,
  householdId: number,
  member: (typeof DEMO_MEMBERS)[DemoMember],
): Promise<{ user: TypedUser; membershipId: number }> {
  const membershipData = {
    displayName: member.displayName,
    language: member.language,
    household: householdId,
    endedAt: null,
    tryQueueVisitId: null,
    tryQueueUnseenAfterSequence: null,
    tryQueueSeenThroughSequence: null,
  };
  const existingMembership = await findByKey(
    payload,
    "household-memberships",
    member.provisioningKey,
  );
  const membership = existingMembership
    ? await payload.update({
        collection: "household-memberships",
        id: existingMembership.id,
        data: membershipData,
        overrideAccess: true,
      })
    : await payload.create({
        collection: "household-memberships",
        data: { ...membershipData, provisioningKey: member.provisioningKey },
        overrideAccess: true,
      });

  const accessKey = `${member.provisioningKey}-access`;
  const accessData = {
    provisioningKey: accessKey,
    username: accessKey,
    accessKey: member.accessKey,
    password: member.accessKey,
    accessKeySource: "env" as const,
    membership: membership.id,
  };
  const existingAccess = await findByKey(payload, "product-accesses", accessKey);

  if (existingAccess) {
    await payload.update({
      collection: "product-accesses",
      id: existingAccess.id,
      data: accessData,
      overrideAccess: true,
    });
  } else {
    await payload.create({
      collection: "product-accesses",
      data: accessData,
      overrideAccess: true,
    });
  }

  const login = await payload.login({
    collection: "product-accesses",
    data: { username: accessKey, password: member.accessKey },
  });

  if (!login.user) {
    throw new Error(`The demo member ${member.displayName} could not sign in.`);
  }

  return { user: login.user, membershipId: membership.id };
}

async function clearHousehold(payload: Payload, householdId: number): Promise<void> {
  for (const collection of HOUSEHOLD_COLLECTIONS) {
    await payload.delete({
      collection,
      where: { household: { equals: householdId } },
      overrideAccess: true,
    });
  }
}

function contentOf(recipe: DemoRecipe) {
  let heading: string | null = null;
  const ingredients = recipe.ingredients.flatMap((line) => {
    if (line.startsWith("## ")) {
      heading = line.slice(3);
      return [];
    }

    return [{ heading, original: line }];
  });

  return normalizeRecipeContent({
    title: recipe.title,
    description: recipe.description,
    imageUrl: recipe.image ? DEMO_IMAGES[recipe.image].url : null,
    servings: recipe.servings,
    yieldText: recipe.yieldText ?? null,
    prepTimeMinutes: recipe.prepTimeMinutes,
    cookTimeMinutes: recipe.cookTimeMinutes,
    totalTimeMinutes: recipe.prepTimeMinutes + recipe.cookTimeMinutes,
    ingredients,
    steps: recipe.steps.map((text) => ({ text })),
    tags: recipe.tags,
    course: recipe.course,
    cuisine: recipe.cuisine,
    occasion: recipe.occasion ?? null,
    diets: recipe.diets ?? [],
    difficulty: recipe.difficulty,
    notes: recipe.notes ?? null,
    publisher: recipe.publisher ?? null,
    creatorName: recipe.creatorName ?? null,
  });
}

function sourceData(recipe: DemoRecipe) {
  const { source } = recipe;

  switch (source.kind) {
    case "url":
      return { url: source.url, creatorHandle: source.creatorHandle };
    case "photo":
      return { kind: "photo" as const, page: source.page };
    default:
      return { kind: source.kind };
  }
}

/**
 * Resets the demo Household to the same state every time: the two demo
 * members, four folders and the 50 Recipes of ./demo-recipes.ts with their
 * Cookings, Cook-soon votes and Meal plan, dated relative to `today`.
 * Everything is written through the members' own operations, so the
 * collection rules apply as in the app. Other Households stay untouched.
 */
export async function seedDemoHousehold(
  payload: Payload,
  { origin, today }: { origin: string; today: string },
): Promise<SeedDemoHouseholdResult> {
  await syncIngredientCatalog(payload);

  const householdId = await ensureHousehold(payload);
  await clearHousehold(payload, householdId);

  const members = {
    lena: await ensureMember(payload, householdId, DEMO_MEMBERS.lena),
    tom: await ensureMember(payload, householdId, DEMO_MEMBERS.tom),
  };
  const reqs: Record<DemoMember, PayloadRequest> = {
    lena: await createLocalReq({ user: members.lena.user }, payload),
    tom: await createLocalReq({ user: members.tom.user }, payload),
  };

  const folderIds = new Map<string, number>();
  for (const name of DEMO_FOLDERS) {
    const folder = await payload.create({
      collection: "recipe-folders",
      data: { name, nameKey: "", household: householdId },
      overrideAccess: false,
      req: reqs.lena,
    });
    folderIds.set(name, folder.id);
  }

  // The first Recipe of the list is the newest, as in a real library.
  const created: { recipe: DemoRecipe; id: number }[] = [];
  for (const recipe of [...DEMO_RECIPES].reverse()) {
    const req = reqs[recipe.addedBy];
    const source = await payload.create({
      collection: "sources",
      data: { household: householdId, identityKey: "", ...sourceData(recipe) },
      depth: 0,
      overrideAccess: false,
      req,
    });
    const doc = await payload.create({
      collection: "recipes",
      data: {
        ...recipeContentData(contentOf(recipe)),
        language: recipe.language,
        estimatesCheckedAt: new Date().toISOString(),
        linkOnly: false,
        titleLookupStatus: "succeeded",
        household: householdId,
        addedBy: members[recipe.addedBy].membershipId,
        source: source.id,
        inTryQueue: !recipe.state?.kept,
        judgment: "neutral",
        folders: (recipe.state?.folders ?? []).map((name) => folderIds.get(name)!),
      },
      depth: 0,
      overrideAccess: false,
      req,
    });
    created.push({ recipe, id: doc.id });
  }

  let planned = 0;
  let cookings = 0;
  let votes = 0;

  for (const { recipe, id } of created) {
    const req = reqs[recipe.addedBy];
    const state = recipe.state ?? {};

    for (const days of state.planned ?? []) {
      await planRecipe(req, id, addDays(today, days));
      planned += 1;
    }

    for (const daysAgo of [...(state.cooked ?? [])].sort((a, b) => b - a)) {
      await recordCooking(req, id, { cookedOn: addDays(today, -daysAgo) });
      cookings += 1;
    }

    if (state.judgment) {
      await setRecipeJudgment(req, id, state.judgment);
    }

    for (const member of state.votes ?? []) {
      await setCookSoonVote(reqs[member], id, true);
      votes += 1;
    }
  }

  const normalizedOrigin = origin.replace(/\/$/, "");

  return {
    householdId,
    recipes: created.length,
    cookings,
    votes,
    planned,
    accessUrls: Object.values(DEMO_MEMBERS).map(({ displayName, accessKey }) => ({
      displayName,
      url: `${normalizedOrigin}/enter/${encodeURIComponent(accessKey)}`,
    })),
  };
}

