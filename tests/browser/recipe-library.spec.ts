import { createServer, type Server } from "node:http";

import { type Browser, expect, type Page, test } from "@playwright/test";
import sharp from "sharp";

/**
 * Member journeys through Capture → review → confirm, the Recipe library,
 * Cookings, judgments, and the language setting. The server side of each
 * rule is covered in tests/integration; these check that the screens
 * carry a member through.
 *
 * - The journeys share one Household and one database (one worker), so
 *   each uses Recipe titles of its own and never asserts a total count.
 * - A member's default language is German. `enter` sets English, so the
 *   journeys can name controls by their English texts; the language
 *   journey checks German.
 * - Link Captures read a local Source server with schema.org data. Text,
 *   photo and Instagram Captures need the model, and Instagram Captures
 *   need Instagram: the dev server answers those calls itself
 *   (tests/browser/fake-outside.mjs), so none of them leaves the machine.
 */
test.setTimeout(120_000);

let sourceServer: Server;
let sourceOrigin: string;

function recipePage(name: string): string {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name,
    recipeYield: "2 servings",
    totalTime: "PT25M",
    recipeIngredient: ["200 g spaghetti", "1 lemon", "2 tbsp olive oil"],
    recipeInstructions: [
      { "@type": "HowToStep", text: "Cook the spaghetti." },
      { "@type": "HowToStep", text: "Toss with lemon juice and olive oil." },
    ],
  };

  return `<!doctype html><html lang="en"><head><title>${name}</title>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head><body><h1>${name}</h1></body></html>`;
}

test.beforeAll(async () => {
  sourceServer = createServer((request, response) => {
    if (request.url === "/gone") {
      response.writeHead(404, { "content-type": "text/html" }).end("<title>Not found</title>");
      return;
    }

    response
      .writeHead(200, { "content-type": "text/html; charset=utf-8" })
      .end(recipePage("Lemon Spaghetti"));
  });

  await new Promise<void>((resolve) => {
    sourceServer.listen(0, "127.0.0.1", resolve);
  });
  const address = sourceServer.address();

  if (!address || typeof address === "string") {
    throw new Error("Expected the Source server to use a TCP port.");
  }

  sourceOrigin = `http://127.0.0.1:${address.port}`;
});

test.afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    sourceServer.close((error) => (error ? reject(error) : resolve()));
  });
});

async function graphql<Data>(
  page: Page,
  query: string,
  variables: Record<string, unknown> = {},
): Promise<Data> {
  const response = await page.request.post("/api/graphql", { data: { query, variables } });
  const body = (await response.json()) as { data?: Data; errors?: { message: string }[] };

  if (!body.data || body.errors?.length) {
    throw new Error(body.errors?.[0]?.message ?? "The GraphQL request failed.");
  }
  return body.data;
}

/** Signs a trial member in, in a browser context of their own, with an English interface. */
async function enter(
  browser: Browser,
  member: "alex" | "sam",
  language: "EN" | "DE" = "EN",
): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto(`/enter/browser-access-${member}`);
  await expect(page).toHaveURL(/\/$/);
  await graphql(page, "mutation ($language: AppLanguage!) { setMyLanguage(language: $language) }", {
    language,
  });

  return page;
}

/** A Recipe written by hand: the quick way to a Recipe for journeys that are not about Capture. */
async function writeRecipe(page: Page, title: string, addToTryQueue = true): Promise<void> {
  await graphql(
    page,
    `mutation ($content: RecipeContentInput!, $add: Boolean!) {
      createRecipe(content: $content, addToTryQueue: $add) { __typename }
    }`,
    {
      add: addToTryQueue,
      content: {
        title,
        ingredients: [{ original: "1 onion" }],
        steps: [{ text: "Cook it." }],
      },
    },
  );
}

const views = (page: Page) => page.getByRole("group", { name: "Recipe views" });
const card = (page: Page, title: string) =>
  page.getByTestId("recipe-card").filter({ hasText: title });

async function openView(page: Page, view: RegExp): Promise<void> {
  await page.goto("/library");
  if (view.test("Try queue")) {
    await views(page).getByRole("button", { name: view }).click({ timeout: 15_000 });
    return;
  }
  // The other views are in the menu next to the Try queue.
  await views(page).getByRole("button", { name: "Recipe views" }).click({ timeout: 15_000 });
  await page.getByRole("menuitemradio", { name: view }).click({ timeout: 15_000 });
  // The menu stays open after a choice and covers the cards.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

async function openRecipe(page: Page, title: string): Promise<void> {
  await openView(page, /All Recipes/);
  await card(page, title).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
}

test("a member captures a link, reviews it and saves it; the other member sees it as New", async ({
  browser,
}) => {
  const alex = await enter(browser, "alex");

  await alex.goto("/captures");
  await alex.getByLabel("Paste a recipe link").fill(`${sourceOrigin}/lemon-spaghetti`);
  await alex.getByRole("button", { name: "Capture", exact: true }).click();

  // The Capture draft opens for review once Foodorio has read the page.
  await expect(alex).toHaveURL(/\/captures\/\d+$/);
  await expect(alex.getByLabel("Title")).toHaveValue("Lemon Spaghetti", { timeout: 60_000 });
  await expect(alex.getByLabel("Ingredients")).toHaveValue(/200 g spaghetti/);

  // Until a member confirms it, a draft is not a Recipe.
  const sam = await enter(browser, "sam");
  await openView(sam, /All Recipes/);
  await expect(card(sam, "Lemon Spaghetti")).toHaveCount(0);

  await alex.getByRole("button", { name: "Save to Try queue" }).click();
  await expect(alex).toHaveURL(/\/recipes\/\d+$/);
  await expect(alex.getByRole("heading", { name: "Lemon Spaghetti" })).toBeVisible();
  await expect(alex.getByText("In the Try queue")).toBeVisible();
  await expect(alex.getByRole("link", { name: "Open original" }).first()).toHaveAttribute(
    "href",
    `${sourceOrigin}/lemon-spaghetti`,
  );

  // The draft is gone from Captures.
  await alex.goto("/captures");
  await expect(alex.getByText("Nothing waiting for review")).toBeVisible();

  // Sam finds it in the Try queue, marked as New.
  await openView(sam, /Try queue/);
  await expect(card(sam, "Lemon Spaghetti")).toBeVisible();
  await expect(card(sam, "Lemon Spaghetti").getByText("New", { exact: true })).toBeVisible();

  // Alex added it, so it is not New for Alex.
  await openView(alex, /Try queue/);
  await expect(card(alex, "Lemon Spaghetti")).toBeVisible();
  await expect(card(alex, "Lemon Spaghetti").getByText("New", { exact: true })).toHaveCount(0);

  // The same Source again resolves to the Recipe; no second Recipe appears.
  await alex.goto("/captures");
  await alex.getByLabel("Paste a recipe link").fill(`${sourceOrigin}/lemon-spaghetti`);
  await alex.getByRole("button", { name: "Capture", exact: true }).click();
  await expect(alex).toHaveURL(/\/(recipes|captures)\/\d+$/);
  await openView(alex, /All Recipes/);
  await expect(card(alex, "Lemon Spaghetti")).toHaveCount(1);
});

test("a Capture that cannot be read needs attention and can be deleted", async ({ browser }) => {
  const alex = await enter(browser, "alex");

  await alex.goto("/captures");
  await alex.getByLabel("Paste a recipe link").fill(`${sourceOrigin}/gone`);
  await alex.getByRole("button", { name: "Capture", exact: true }).click();

  await expect(alex).toHaveURL(/\/captures\/\d+$/);
  await expect(alex.getByText("The recipe could not be read")).toBeVisible({ timeout: 60_000 });

  // Any member sees the draft under Captures.
  const sam = await enter(browser, "sam");
  await sam.goto("/captures");
  await expect(sam.getByTestId("capture-draft")).toContainText("Needs attention");

  alex.once("dialog", (dialog) => dialog.accept());
  await alex.getByRole("button", { name: "Delete draft" }).click();
  await expect(alex).toHaveURL(/\/captures$/);
  await expect(alex.getByText("Nothing waiting for review")).toBeVisible();
});

const captureMode = (page: Page, mode: "Photo" | "Text") =>
  page.getByRole("group", { name: "How to add a recipe" }).getByRole("button", { name: mode });

test("a member pastes recipe text and saves the Recipe that Foodorio reads from it", async ({
  browser,
}) => {
  const alex = await enter(browser, "alex");

  await alex.goto("/captures");
  await captureMode(alex, "Text").click();

  // Something that is no link is refused before anything is sent.
  await alex.getByLabel("Paste the recipe text").fill("Pasted Tomato Soup");
  await alex.getByLabel("Source link (optional)").fill("a cookbook");
  await alex.getByRole("button", { name: "Read recipe" }).click();
  await expect(alex.getByText(/Foodorio found no link in that text/)).toBeVisible();
  await expect(alex).toHaveURL(/\/captures$/);

  await alex
    .getByLabel("Paste the recipe text")
    .fill(
      [
        "Pasted Tomato Soup",
        "- 400 g tomatoes",
        "- 1 onion",
        "1. Cook the onion until soft.",
        "2. Add the tomatoes and simmer.",
      ].join("\n"),
    );
  await alex.getByLabel("Source link (optional)").fill(`${sourceOrigin}/tomato-soup-blog`);
  await alex.getByRole("button", { name: "Read recipe" }).click();

  await expect(alex).toHaveURL(/\/captures\/\d+$/);
  await expect(alex.getByLabel("Title")).toHaveValue("Pasted Tomato Soup", { timeout: 60_000 });
  await expect(alex.getByLabel("Ingredients")).toHaveValue(/400 g tomatoes\n1 onion/);

  // The member corrects the draft in review; the Recipe keeps the correction.
  await alex.getByLabel("Title").fill("Tomato Soup from the Blog");
  await alex.getByRole("button", { name: "Save to Try queue" }).click();
  await expect(alex).toHaveURL(/\/recipes\/\d+$/);
  await expect(alex.getByRole("heading", { name: "Tomato Soup from the Blog" })).toBeVisible();
  await expect(alex.getByText("Add the tomatoes and simmer.")).toBeVisible();
  await expect(alex.getByRole("link", { name: "Open original" }).first()).toHaveAttribute(
    "href",
    `${sourceOrigin}/tomato-soup-blog`,
  );

  const sam = await enter(browser, "sam");
  await openView(sam, /Try queue/);
  await expect(card(sam, "Tomato Soup from the Blog")).toBeVisible();
});

/** A photo a phone could have taken: a plain JPEG, larger than the upload size limit of one side. */
async function photo(name: string, color: string) {
  const buffer = await sharp({
    create: { width: 2400, height: 1800, channels: 3, background: color },
  })
    .jpeg()
    .toBuffer();

  return { name, mimeType: "image/jpeg", buffer };
}

test("a member photographs recipe pages and a dish photo; the Recipe keeps the dish photo", async ({
  browser,
}) => {
  const alex = await enter(browser, "alex");

  await alex.goto("/captures");
  await captureMode(alex, "Photo").click();
  await expect(alex.getByRole("button", { name: "Read pages" })).toBeDisabled();

  await alex
    .getByTestId("photo-pages-input")
    .setInputFiles([
      await photo("page-a.jpg", "#f4efe6"),
      await photo("page-b.jpg", "#e9e2d4"),
      await photo("wrong-page.jpg", "#333333"),
    ]);
  const pages = alex.getByRole("list", { name: "Recipe pages" }).getByRole("listitem");
  await expect(pages).toHaveCount(3);

  // The member takes a wrong photo out and adds the dish photo.
  await alex.getByRole("button", { name: "Remove page 3 (wrong-page.jpg)" }).click();
  await expect(pages).toHaveCount(2);
  await alex.getByTestId("photo-dish-input").setInputFiles(await photo("dish.jpg", "#c8553d"));
  await expect(alex.getByRole("button", { name: "Remove dish photo (dish.jpg)" })).toBeVisible();

  await alex.getByRole("button", { name: "Read 2 pages" }).click();

  await expect(alex).toHaveURL(/\/captures\/\d+$/, { timeout: 30_000 });
  await expect(alex.getByLabel("Title")).toHaveValue("Photo Page Pancakes", { timeout: 60_000 });
  await expect(alex.getByLabel("Ingredients")).toHaveValue(/250 g flour/);

  await alex.getByRole("button", { name: "Save to Try queue" }).click();
  await expect(alex).toHaveURL(/\/recipes\/\d+$/);
  await expect(alex.getByRole("heading", { name: "Photo Page Pancakes" })).toBeVisible();
  await expect(alex.getByText("Fry thin pancakes in a hot pan.")).toBeVisible();

  // The dish photo is the Recipe image: reddish, not the pale page photos.
  const imageUrl = await alex.locator("img[src]").first().getAttribute("src");
  const image = await alex.request.get(imageUrl!);
  expect(image.ok()).toBe(true);
  const { dominant } = await sharp(await image.body()).stats();
  expect(dominant.r).toBeGreaterThan(dominant.g + 50);

  const sam = await enter(browser, "sam");
  await openView(sam, /Try queue/);
  await expect(card(sam, "Photo Page Pancakes")).toBeVisible();
});

test("a member captures an Instagram post; the Recipe keeps the caption recipe, creator and image", async ({
  browser,
}) => {
  const alex = await enter(browser, "alex");
  // The post that tests/browser/fake-outside.mjs serves, as the Instagram app shares it.
  const shared = "https://www.instagram.com/p/BrowserTestPost/?igsh=abc123";
  const permalink = "https://www.instagram.com/p/BrowserTestPost/";

  await alex.goto("/captures");
  await alex.getByLabel("Paste a recipe link").fill(shared);
  await alex.getByRole("button", { name: "Capture", exact: true }).click();

  await expect(alex).toHaveURL(/\/captures\/\d+$/);
  await expect(alex.getByLabel("Title")).toHaveValue("Insta Lemon Pasta", { timeout: 60_000 });
  // Hashtags are not ingredients.
  await expect(alex.getByLabel("Ingredients")).toHaveValue("200 g pasta\n1 lemon");

  await alex.getByRole("button", { name: "Save to Try queue" }).click();
  await expect(alex).toHaveURL(/\/recipes\/\d+$/);
  await expect(alex.getByRole("heading", { name: "Insta Lemon Pasta" })).toBeVisible();
  await expect(alex.getByText("Toss it with lemon juice.")).toBeVisible();
  // The Recipe names the creator and links to the post.
  await expect(alex.getByRole("link", { name: "Instagram · @browser.cook" })).toHaveAttribute(
    "href",
    shared,
  );
  await expect(alex.getByRole("link", { name: "Open in Instagram" })).toHaveAttribute("href", shared);

  // Foodorio stores the post image: Instagram's own image links expire.
  const imageUrl = await alex.locator("img[src]").first().getAttribute("src");
  expect(imageUrl).not.toContain("cdninstagram");
  const image = await alex.request.get(imageUrl!);
  expect(image.ok()).toBe(true);
  const { dominant } = await sharp(await image.body()).stats();
  expect(dominant.g).toBeGreaterThan(dominant.r + 30);

  // The same post again, as a plain link, makes no second Recipe.
  await alex.goto("/captures");
  await alex.getByLabel("Paste a recipe link").fill(permalink);
  await alex.getByRole("button", { name: "Capture", exact: true }).click();
  await expect(alex).toHaveURL(/\/(recipes|captures)\/\d+$/);
  await openView(alex, /All Recipes/);
  await expect(card(alex, "Insta Lemon Pasta")).toHaveCount(1);
});

test("an Instagram post that Instagram does not share tells the member to paste the caption", async ({
  browser,
}) => {
  const alex = await enter(browser, "alex");

  await alex.goto("/captures");
  await alex.getByLabel("Paste a recipe link").fill("https://www.instagram.com/reel/PrivateReel/");
  await alex.getByRole("button", { name: "Capture", exact: true }).click();

  await expect(alex).toHaveURL(/\/captures\/\d+$/);
  await expect(alex.getByText("The recipe could not be read")).toBeVisible({ timeout: 60_000 });
  await expect(alex.getByText(/Instagram did not share this post without a login/)).toBeVisible();

  alex.once("dialog", (dialog) => dialog.accept());
  await alex.getByRole("button", { name: "Delete draft" }).click();
  await expect(alex).toHaveURL(/\/captures$/);
});

test("a Cooking is deliberate, undoable and shared", async ({ browser }) => {
  const alex = await enter(browser, "alex");
  const sam = await enter(browser, "sam");
  await writeRecipe(alex, "Shared Curry");

  await openRecipe(alex, "Shared Curry");
  await alex.getByRole("button", { name: "Confirm cooked" }).click();
  await expect(alex.getByText("Cooking recorded for today")).toBeVisible();

  // Undo takes the Cooking back: the Recipe stays in the Try queue.
  await alex.getByRole("button", { name: "Undo" }).click();
  await expect(alex.getByText("Cooking undone.")).toBeVisible();
  await openView(sam, /Cooked recently/);
  await expect(card(sam, "Shared Curry")).toHaveCount(0);
  await openView(sam, /Try queue/);
  await expect(card(sam, "Shared Curry")).toBeVisible();

  // A kept Cooking moves the Recipe from the Try queue to Cooked recently, for both members.
  await alex.getByRole("button", { name: "Confirm cooked" }).click();
  await expect(alex.getByText("Cooking recorded for today")).toBeVisible();
  await alex.getByRole("button", { name: "Not now" }).click();

  await openView(sam, /Cooked recently/);
  await expect(card(sam, "Shared Curry")).toContainText("Cooked today");
  await openView(sam, /Try queue/);
  await expect(card(sam, "Shared Curry")).toHaveCount(0);

  // The other member can record a Cooking of the same Recipe.
  await openRecipe(sam, "Shared Curry");
  await expect(sam.getByText("Cooked 1×")).toBeVisible();
  await sam.getByRole("button", { name: "Confirm cooked" }).click();
  await expect(sam.getByText("Cooking recorded for today")).toBeVisible();
  await sam.getByRole("button", { name: "Not now" }).click();
  await expect(sam.getByText("Cooked 2×")).toBeVisible();
});

test("members set and reverse a Recipe judgment", async ({ browser }) => {
  const alex = await enter(browser, "alex");
  const sam = await enter(browser, "sam");
  await writeRecipe(alex, "Judgment Risotto");

  await openRecipe(alex, "Judgment Risotto");
  const judgment = alex.getByRole("group", { name: "Recipe judgment" });

  // Favorite: the Household's judgment, so Sam sees it too.
  await judgment.getByRole("button", { name: "Favorite" }).click();
  await expect(judgment.getByRole("button", { name: "Favorite" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await openView(sam, /Favorites/);
  await expect(card(sam, "Judgment Risotto")).toBeVisible();

  // Discard: out of the active views, kept in Discarded.
  await judgment.getByRole("button", { name: "Discard" }).click();
  await expect(judgment.getByRole("button", { name: "Discard" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await openView(sam, /Favorites/);
  await expect(card(sam, "Judgment Risotto")).toHaveCount(0);
  await openView(sam, /Try queue/);
  await expect(card(sam, "Judgment Risotto")).toHaveCount(0);
  await openView(sam, /Discarded/);
  await expect(card(sam, "Judgment Risotto")).toBeVisible();

  // Sam restores it: a Recipe that was never cooked returns to the Try queue.
  await card(sam, "Judgment Risotto").click();
  await sam
    .getByRole("group", { name: "Recipe judgment" })
    .getByRole("button", { name: "Keep" })
    .click();
  await openView(sam, /Discarded/);
  await expect(card(sam, "Judgment Risotto")).toHaveCount(0);
  await openView(alex, /Try queue/);
  await expect(card(alex, "Judgment Risotto")).toBeVisible();
});

test("Home searches while a member types, and Back returns to the results", async ({ browser }) => {
  const alex = await enter(browser, "alex");
  await writeRecipe(alex, "Quince Crumble");
  await alex.goto("/");

  // No Enter: the results take the place of the lists.
  await alex.getByRole("searchbox").pressSequentially("quin");
  const results = alex.getByRole("region", { name: "Search results" });
  await expect(results.getByTestId("recipe-card")).toHaveCount(1);
  await card(alex, "Quince Crumble").getByRole("link").first().click();
  await expect(alex).toHaveURL(/\/recipes\/\d+$/);
  await expect(alex.getByRole("heading", { name: "Quince Crumble" })).toBeVisible();

  await alex.goBack();
  await expect(alex.getByRole("searchbox")).toHaveValue("quin");
  await expect(card(alex, "Quince Crumble")).toBeVisible();

  // Enter opens the library with the same text.
  await alex.getByRole("searchbox").press("Enter");
  await expect(alex).toHaveURL(/\/library\?q=quin$/);
});

test("on a phone a Recipe with many suggested tags fits the screen and keeps its buttons", async ({
  browser,
}) => {
  const alex = await enter(browser, "alex");
  await alex.setViewportSize({ width: 360, height: 560 });
  await writeRecipe(alex, "Tagged Stew");

  // Suggested values come from the model; the answer gets them here.
  await alex.route("**/api/graphql", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    if (body.data?.recipe?.title) {
      Object.assign(body.data.recipe, {
        course: "main",
        cuisine: "italian",
        diets: ["vegetarian", "vegan", "glutenFree", "dairyFree"],
        estimatedFields: ["course", "cuisine", "diets"],
        tags: ["Weeknight cooking", "Meal prep", "One pot", "Family dinner"],
        creatorName: "a_very_long_account_name_without_any_spaces_official",
      });
    }
    await route.fulfill({ response, json: body });
  });
  await alex.goto("/library");
  await card(alex, "Tagged Stew").getByRole("link").first().click();
  await expect(alex.getByText("Family dinner")).toBeAttached();
  expect(await alex.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

  // Scrolled down to the steps, the buttons stay in reach in a small bar.
  const bar = alex.getByTestId("recipe-bar");
  await expect(bar).toHaveCount(0);
  await alex.getByRole("link", { name: "Steps", exact: true }).click();
  await expect(bar.getByRole("link", { name: "Edit recipe" })).toBeInViewport();
  await bar.getByRole("button", { name: "Back" }).click();
  await expect(alex).toHaveURL(/\/library$/);
});

test("the interface follows the member's language setting, not the browser", async ({ browser }) => {
  // German is the default language of a member; the test browser asks for English.
  const sam = await enter(browser, "sam", "DE");

  await sam.goto("/household");
  await expect(sam.locator("html")).toHaveAttribute("lang", "de");
  await expect(sam.getByRole("heading", { name: "Haushalt", exact: true })).toBeVisible();
  await expect(sam.getByRole("link", { name: "Rezepte", exact: true })).toBeVisible();

  // The other member keeps their own language.
  const alex = await enter(browser, "alex");
  await alex.goto("/household");
  await expect(alex.locator("html")).toHaveAttribute("lang", "en");
  await expect(alex.getByRole("heading", { name: "Household", exact: true })).toBeVisible();

  // Changing the setting changes the interface at once, and it stays after a reload.
  await sam.getByRole("radio", { name: "Englisch" }).click();
  await expect(sam.getByRole("heading", { name: "Household", exact: true })).toBeVisible();
  await expect(sam.locator("html")).toHaveAttribute("lang", "en");
  await sam.reload();
  await expect(sam.getByRole("radio", { name: "English" })).toHaveAttribute("aria-checked", "true");

  await sam.getByRole("radio", { name: "German" }).click();
  await expect(sam.getByRole("heading", { name: "Haushalt", exact: true })).toBeVisible();
});

test("a member adds a Wine, takes the Bottle out and finds it at the Shop", async ({ browser }) => {
  const alex = await enter(browser, "alex");
  const sam = await enter(browser, "sam");

  await alex.getByRole("link", { name: "Wine", exact: true }).click();
  await expect(alex.getByRole("heading", { name: "Cellar", exact: true })).toBeVisible();
  await alex.getByRole("button", { name: "Capture a Wine" }).click();
  await alex.getByRole("button", { name: "Enter without a photo" }).click();
  await alex.getByLabel("Producer").fill("Weingut Beispiel");
  await alex.getByRole("button", { name: "Continue" }).click();
  await alex.getByRole("button", { name: /We bought it/ }).click();
  await alex.getByLabel(/^Shop/).fill("Corner Wines");
  await alex.getByRole("button", { name: "Save", exact: true }).click();
  await expect(alex).toHaveURL(/\/wine\?wine=\d+$/);

  // The other member takes the only Bottle out and likes it.
  await sam.goto("/wine");
  await sam.getByRole("button", { name: /^Take a Bottle out: Weingut Beispiel/ }).click();
  await expect(sam.getByRole("heading", { name: "Bottle taken out" })).toBeVisible();
  await sam.getByRole("button", { name: "Favorite", exact: true }).click();
  await sam.getByRole("button", { name: "Save", exact: true }).click();
  await expect(sam.getByText("The Cellar is empty")).toBeVisible();

  // So it is a Favorite to buy again at that Shop.
  await alex.goto("/wine/shops");
  await alex.getByRole("link", { name: /Corner Wines/ }).click();
  await expect(alex).toHaveURL(/\/wine\/all\?/);
  await expect(alex.getByRole("link", { name: /Weingut Beispiel/ })).toBeVisible();

  // The app opens in the mode that was used last.
  await alex.goto("/");
  await expect(alex).toHaveURL(/\/wine$/);
});
