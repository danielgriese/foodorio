import { createServer, type Server } from "node:http";

import { type Browser, expect, type Page, test } from "@playwright/test";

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
 * - Recipes come from a local Source server with schema.org data, so no
 *   model is called.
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

const views = (page: Page) => page.getByRole("navigation", { name: "Recipe views" });
const card = (page: Page, title: string) =>
  page.getByTestId("recipe-card").filter({ hasText: title });

async function openView(page: Page, view: RegExp): Promise<void> {
  await page.goto("/library");
  await views(page).getByRole("button", { name: view }).click();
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

test("the interface follows the member's language setting, not the browser", async ({ browser }) => {
  // German is the default language of a member; the test browser asks for English.
  const sam = await enter(browser, "sam", "DE");

  await sam.goto("/household");
  await expect(sam.locator("html")).toHaveAttribute("lang", "de");
  await expect(sam.getByRole("heading", { name: "Haushalt", exact: true })).toBeVisible();
  await expect(sam.getByRole("link", { name: "Rezeptsammlung" })).toBeVisible();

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
