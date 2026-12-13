import type { Payload, TypedUser } from "payload";
import { createLocalReq } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresTestDatabase } from "../helpers/postgres-test-database";

import {
  captureRecipeSource,
  completeDraftExtraction,
  configureCaptureExtraction,
  confirmCapture,
  submitCapture,
} from "../../src/capture/capture-drafts";
import { provisionTrialHousehold } from "../../src/provisioning/provision-trial-household";
import { folderIds } from "../../src/recipes/recipe-folder-rules";
import {
  createRecipeFolder,
  deleteRecipeFolder,
  listRecipeFolders,
  renameRecipeFolder,
  setCaptureDraftFolders,
  setRecipeFolders,
} from "../../src/recipes/recipe-folders";
import {
  getRecipe,
  saveSourceUrl,
  setRecipeJudgment,
} from "../../src/recipes/recipe-library";
import { searchRecipeLibrary } from "../../src/recipes/recipe-library-search";

await createPostgresTestDatabase("foodorio_folders_test");
process.env.PAYLOAD_SECRET = "ticket-62-integration-test-secret";

let payload: Payload;
let alex: TypedUser;
let sam: TypedUser;
let outsider: TypedUser;

const reqOf = (user: TypedUser) => createLocalReq({ user }, payload);
let urlCount = 0;
const newRecipe = async (user: TypedUser = alex) =>
  saveSourceUrl(await reqOf(user), `https://recipes.example/folder-${(urlCount += 1)}`);
let nameCount = 0;
/** A folder with a name of its own, so the tests do not depend on each other. */
const newFolder = async (user: TypedUser = alex, prefix = "Folder") =>
  createRecipeFolder(await reqOf(user), `${prefix} ${(nameCount += 1)}`);
const foldersOf = async (user: TypedUser, recipeId: number) =>
  folderIds((await getRecipe(await reqOf(user), recipeId)).folders);
const summary = async (user: TypedUser, folderId: number) =>
  (await listRecipeFolders(await reqOf(user))).find(({ id }) => id === folderId);
const titlesIn = async (
  user: TypedUser,
  query: Parameters<typeof searchRecipeLibrary>[1],
) =>
  (await searchRecipeLibrary(await reqOf(user), query)).recipes
    .map(({ id }) => id)
    .sort((a, b) => a - b);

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
    data: { provisioningKey: "folders-other-household" },
  });
  const membership = await payload.create({
    collection: "household-memberships",
    data: {
      provisioningKey: "folders-other-robin",
      household: household.id,
      displayName: "Robin",
    },
  });
  await payload.create({
    collection: "product-accesses",
    data: {
      provisioningKey: "folders-other-robin-access",
      accessKey: "folders-other-robin-key",
      username: "other-robin-access",
      password: "other-access-robin",
      membership: membership.id,
    },
  });
  outsider = await login("other-robin-access", "other-access-robin");
  configureCaptureExtraction(async () => undefined);
});

afterAll(async () => {
  await payload?.destroy();
});

describe("Recipe folder name", () => {
  it("trims the name and refuses the same name in another case", async () => {
    const kids = await createRecipeFolder(await reqOf(alex), "  Kids  ");

    expect(kids.name).toBe("Kids");
    await expect(createRecipeFolder(await reqOf(alex), "kids")).rejects.toThrow(
      'A folder named "Kids" exists already.',
    );
    await expect(createRecipeFolder(await reqOf(sam), "KIDS ")).rejects.toThrow(
      'A folder named "Kids" exists already.',
    );
  });

  it("accepts 1 to 30 characters", async () => {
    await expect(createRecipeFolder(await reqOf(alex), "   ")).rejects.toThrow(
      "Give the folder a name.",
    );
    await expect(createRecipeFolder(await reqOf(alex), "x".repeat(31))).rejects.toThrow(
      "A folder name can have 30 characters at most.",
    );

    const longest = await createRecipeFolder(await reqOf(alex), "y".repeat(30));
    expect(longest.name).toHaveLength(30);
  });

  it("renames a folder, also to another case of its own name, but not to a taken name", async () => {
    const folder = await newFolder(alex, "Rename");
    const taken = await newFolder(alex, "Taken");
    const recipe = await newRecipe();
    await setRecipeFolders(await reqOf(alex), recipe.id, [folder.id]);

    const upper = await renameRecipeFolder(
      await reqOf(alex),
      folder.id,
      folder.name.toUpperCase(),
    );
    expect(upper.name).toBe(folder.name.toUpperCase());

    await expect(
      renameRecipeFolder(await reqOf(alex), folder.id, taken.name.toLowerCase()),
    ).rejects.toThrow(`A folder named "${taken.name}" exists already.`);

    await renameRecipeFolder(await reqOf(sam), folder.id, "Weeknight heroes");
    // The Recipe points at the folder, so it shows the new name.
    expect((await summary(alex, folder.id))?.name).toBe("Weeknight heroes");
    expect(await foldersOf(alex, recipe.id)).toEqual([folder.id]);
  });

  it("lets another Household use the same name", async () => {
    await createRecipeFolder(await reqOf(alex), "Sunday");
    const theirs = await createRecipeFolder(await reqOf(outsider), "sunday");

    expect(theirs.name).toBe("sunday");
  });
});

describe("Recipe folder list", () => {
  it("lists the folders A–Z with counts, the same for every member", async () => {
    const zebra = await createRecipeFolder(await reqOf(alex), "zebra cakes");
    const apple = await createRecipeFolder(await reqOf(sam), "Apple days");
    const [first, second] = [await newRecipe(alex), await newRecipe(sam)];

    await setRecipeFolders(await reqOf(alex), first.id, [zebra.id, apple.id]);
    await setRecipeFolders(await reqOf(sam), second.id, [zebra.id]);

    const forAlex = await listRecipeFolders(await reqOf(alex));
    const names = forAlex.map(({ name }) => name);

    expect(names).toEqual(
      [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })),
    );
    expect(names.indexOf("Apple days")).toBeLessThan(names.indexOf("zebra cakes"));
    expect(forAlex.find(({ id }) => id === zebra.id)?.recipeCount).toBe(2);
    expect(forAlex.find(({ id }) => id === apple.id)?.recipeCount).toBe(1);
    expect(await listRecipeFolders(await reqOf(sam))).toEqual(forAlex);
  });

  it("shows an empty folder with count 0", async () => {
    const empty = await newFolder();

    expect((await summary(alex, empty.id))?.recipeCount).toBe(0);
  });

  it("does not count a Discarded Recipe, and counts it again when restored", async () => {
    const folder = await newFolder();
    const recipe = await newRecipe();
    await setRecipeFolders(await reqOf(alex), recipe.id, [folder.id]);

    await setRecipeJudgment(await reqOf(alex), recipe.id, "discarded");
    expect((await summary(alex, folder.id))?.recipeCount).toBe(0);
    // The Discarded Recipe keeps its folders.
    expect(await foldersOf(alex, recipe.id)).toEqual([folder.id]);

    await setRecipeJudgment(await reqOf(alex), recipe.id, "neutral");
    expect((await summary(alex, folder.id))?.recipeCount).toBe(1);
  });
});

describe("Recipe folder Household isolation", () => {
  it("hides the folders of another Household", async () => {
    const mine = await newFolder(alex);
    const theirs = await newFolder(outsider);

    const forAlex = (await listRecipeFolders(await reqOf(alex))).map(({ id }) => id);
    const forOutsider = (await listRecipeFolders(await reqOf(outsider))).map(({ id }) => id);

    expect(forAlex).toContain(mine.id);
    expect(forAlex).not.toContain(theirs.id);
    expect(forOutsider).toEqual([theirs.id, ...forOutsider.filter((id) => id !== theirs.id)]);
    expect(forOutsider).not.toContain(mine.id);
    await expect(
      payload.findByID({
        collection: "recipe-folders",
        id: theirs.id,
        user: alex,
        overrideAccess: false,
      }),
    ).rejects.toThrow();
  });

  it("refuses to rename or delete a folder of another Household", async () => {
    const theirs = await newFolder(outsider);

    await expect(
      renameRecipeFolder(await reqOf(alex), theirs.id, "Taken over"),
    ).rejects.toThrow("This folder does not exist.");
    await expect(deleteRecipeFolder(await reqOf(alex), theirs.id)).rejects.toThrow(
      "This folder does not exist.",
    );
    expect((await summary(outsider, theirs.id))?.name).toBe(theirs.name);
  });

  it("refuses a folder of another Household on a Recipe and on a Capture draft", async () => {
    const mine = await newFolder(alex);
    const theirs = await newFolder(outsider);
    const recipe = await newRecipe();
    const { draftId } = await submitCapture(
      await reqOf(alex),
      "https://recipes.example/folder-draft-isolation",
    );

    await expect(
      setRecipeFolders(await reqOf(alex), recipe.id, [mine.id, theirs.id]),
    ).rejects.toThrow("This folder does not exist.");
    expect(await foldersOf(alex, recipe.id)).toEqual([]);
    await expect(
      setCaptureDraftFolders(await reqOf(alex), draftId!, [theirs.id]),
    ).rejects.toThrow("This folder does not exist.");
    // A direct write with the member's access is refused too.
    await expect(
      payload.update({
        collection: "recipes",
        id: recipe.id,
        data: { folders: [theirs.id] },
        user: alex,
        overrideAccess: false,
      }),
    ).rejects.toThrow("This folder does not exist.");
  });

  it("refuses to set folders on a Recipe of another Household", async () => {
    const mine = await newFolder(alex);
    const theirRecipe = await newRecipe(outsider);

    await expect(
      setRecipeFolders(await reqOf(alex), theirRecipe.id, [mine.id]),
    ).rejects.toThrow();
    expect(await foldersOf(outsider, theirRecipe.id)).toEqual([]);
  });
});

describe("Recipe library folder filter", () => {
  it("combines the folder with the view, the text search and a facet", async () => {
    const folder = await newFolder();
    const inQueue = await newRecipe();
    const quick = await newRecipe();
    const slowFavorite = await newRecipe();
    const outside = await newRecipe();

    await payload.update({
      collection: "recipes",
      id: quick.id,
      data: { title: "Quick lentil soup", totalTimeMinutes: 20 },
    });
    await payload.update({
      collection: "recipes",
      id: slowFavorite.id,
      data: { title: "Slow lentil stew", totalTimeMinutes: 90 },
    });
    await payload.update({
      collection: "recipes",
      id: outside.id,
      data: { title: "Quick lentil salad", totalTimeMinutes: 20 },
    });
    await setRecipeJudgment(await reqOf(alex), slowFavorite.id, "favorite");
    // A Favorite that was never cooked leaves the Try queue only by a Cooking;
    // take this one out, so the view filter has something to remove.
    await payload.update({
      collection: "recipes",
      id: slowFavorite.id,
      data: { inTryQueue: false },
      context: { allowRecipeLifecycleMutation: true },
    });

    for (const recipe of [inQueue, quick, slowFavorite]) {
      await setRecipeFolders(await reqOf(alex), recipe.id, [folder.id]);
    }

    const all = [inQueue.id, quick.id, slowFavorite.id].sort((a, b) => a - b);

    expect(await titlesIn(alex, { view: "all", folder: folder.id })).toEqual(all);
    expect(await titlesIn(sam, { view: "all", folder: folder.id })).toEqual(all);
    expect(await titlesIn(alex, { view: "try", folder: folder.id })).toEqual(
      [inQueue.id, quick.id].sort((a, b) => a - b),
    );
    expect(
      await titlesIn(alex, { view: "try", folder: folder.id, totalTime: "le30" }),
    ).toEqual([quick.id]);
    expect(
      await titlesIn(alex, { view: "all", folder: folder.id, text: "lentil" }),
    ).toEqual([quick.id, slowFavorite.id].sort((a, b) => a - b));
    expect(await titlesIn(alex, { view: "favorites", folder: folder.id })).toEqual([
      slowFavorite.id,
    ]);
    // Without the folder, the Recipe outside it matches the same filters.
    expect(await titlesIn(alex, { view: "all", text: "quick lentil" })).toEqual(
      [quick.id, outside.id].sort((a, b) => a - b),
    );

    const { facets, totalCount } = await searchRecipeLibrary(await reqOf(alex), {
      view: "all",
      folder: folder.id,
    });
    const count = (value: string) =>
      facets.views.find((option) => option.value === value)?.count;

    expect(totalCount).toBe(3);
    expect(count("try")).toBe(2);
    expect(count("favorites")).toBe(1);
    expect(facets.totalTimes.find(({ value }) => value === "le30")?.count).toBe(1);
  });

  it("shows a Discarded Recipe of the folder only in the Discarded view", async () => {
    const folder = await newFolder();
    const kept = await newRecipe();
    const discarded = await newRecipe();

    await setRecipeFolders(await reqOf(alex), kept.id, [folder.id]);
    await setRecipeFolders(await reqOf(alex), discarded.id, [folder.id]);
    await setRecipeJudgment(await reqOf(alex), discarded.id, "discarded");

    expect(await titlesIn(alex, { view: "all", folder: folder.id })).toEqual([kept.id]);
    expect(await titlesIn(alex, { view: "discarded", folder: folder.id })).toEqual([
      discarded.id,
    ]);

    const { facets } = await searchRecipeLibrary(await reqOf(alex), {
      view: "all",
      folder: folder.id,
    });
    const count = (value: string) =>
      facets.views.find((option) => option.value === value)?.count;

    expect(count("all")).toBe(1);
    expect(count("discarded")).toBe(1);
  });

  it("gives no Recipe for a folder of another Household", async () => {
    const theirs = await newFolder(outsider);
    const theirRecipe = await newRecipe(outsider);
    await setRecipeFolders(await reqOf(outsider), theirRecipe.id, [theirs.id]);

    expect(await titlesIn(alex, { view: "all", folder: theirs.id })).toEqual([]);
  });
});

describe("Recipe folder delete", () => {
  it("removes the folder from Recipes and Capture drafts and keeps the Recipes", async () => {
    const doomed = await newFolder();
    const kept = await newFolder();
    const recipe = await newRecipe();
    const { draftId } = await submitCapture(
      await reqOf(alex),
      "https://recipes.example/folder-draft-delete",
    );

    await setRecipeFolders(await reqOf(alex), recipe.id, [doomed.id, kept.id]);
    await setCaptureDraftFolders(await reqOf(alex), draftId!, [doomed.id, kept.id]);

    expect(await deleteRecipeFolder(await reqOf(sam), doomed.id)).toBe(true);

    expect(await summary(alex, doomed.id)).toBeUndefined();
    expect(await foldersOf(alex, recipe.id)).toEqual([kept.id]);
    expect((await getRecipe(await reqOf(alex), recipe.id)).title).toBe(recipe.title);
    expect(
      (
        await payload.findByID({ collection: "capture-drafts", id: draftId!, depth: 0 })
      ).folders,
    ).toEqual([kept.id]);
    expect(await titlesIn(alex, { view: "all", folder: doomed.id })).toEqual([]);
    // The name is free again.
    await expect(createRecipeFolder(await reqOf(alex), doomed.name)).resolves.toBeTruthy();
  });
});

describe("Recipe folders at Capture", () => {
  const content = {
    title: "Folder pancakes",
    ingredients: [{ original: "100g plain flour" }],
    steps: [{ text: "Fry thin pancakes." }],
  };

  const extractInto = async (draftId: number) =>
    completeDraftExtraction(await createLocalReq({}, payload), draftId, 1, {
      ok: true,
      content,
      imageId: null,
      method: "json-ld",
      warnings: [],
    });

  it("gives the confirmed Recipe the folders chosen in the review", async () => {
    const folder = await newFolder();
    const { draftId } = await submitCapture(
      await reqOf(alex),
      "https://recipes.example/folder-capture-new",
    );
    await extractInto(draftId!);

    const draft = await setCaptureDraftFolders(await reqOf(alex), draftId!, [folder.id]);
    expect(draft.folders).toEqual([folder.id]);

    const recipe = await confirmCapture(await reqOf(alex), draftId!, content, {
      addToTryQueue: true,
    });

    expect(await foldersOf(alex, recipe.id)).toEqual([folder.id]);
    expect((await summary(alex, folder.id))?.recipeCount).toBe(1);
  });

  it("keeps the folders of a Recipe that a Capture enriches, and adds the chosen ones", async () => {
    const [before, chosen] = [await newFolder(), await newFolder()];
    const stub = await saveSourceUrl(
      await reqOf(alex),
      "https://recipes.example/folder-capture-enrich",
    );
    await setRecipeFolders(await reqOf(alex), stub.id, [before.id]);

    // An already saved link-only Recipe is read through its own Capture.
    const { draftId } = await captureRecipeSource(await reqOf(alex), stub.id);
    await extractInto(draftId!);
    await setCaptureDraftFolders(await reqOf(alex), draftId!, [chosen.id]);

    const recipe = await confirmCapture(await reqOf(alex), draftId!, content, {
      addToTryQueue: true,
    });

    expect(recipe.id).toBe(stub.id);
    expect((await foldersOf(alex, recipe.id)).sort((a, b) => a - b)).toEqual(
      [before.id, chosen.id].sort((a, b) => a - b),
    );
  });
});
