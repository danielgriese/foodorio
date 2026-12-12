import { createServer, type Server } from "node:http";

import { expect, test } from "@playwright/test";

// TODO(private-release): these journeys drive the POC "Source URL" / "Save
// Recipe" form and the old Home layout, which the Capture flow replaced.
// Rewrite them against Capture → review → confirm (see
// tests/integration/capture.test.ts for the server side) before re-enabling.
test.skip(true, "Stale POC journeys; rewrite for the Capture flow.");

let sourceServer: Server;
let sourceOrigin: string;
let releaseDelayedTitle: () => void = () => undefined;

test.beforeAll(async () => {
  sourceServer = createServer(async (request, response) => {
    if (request.url === "/failure") {
      response.writeHead(503).end("Unavailable");
      return;
    }

    if (request.url === "/delayed") {
      await new Promise<void>((resolve) => {
        releaseDelayedTitle = resolve;
      });
      response
        .writeHead(200, { "content-type": "text/html" })
        .end("<title>Patient Pasta</title>");
      return;
    }

    if (request.url === "/cooking-one") {
      response
        .writeHead(200, { "content-type": "text/html" })
        .end("<title>Shared Curry</title>");
      return;
    }

    if (request.url === "/cooking-two") {
      response
        .writeHead(200, { "content-type": "text/html" })
        .end("<title>Recent Soup</title>");
      return;
    }

    if (request.url === "/judgment-cooked") {
      response
        .writeHead(200, { "content-type": "text/html" })
        .end("<title>Judgment Risotto</title>");
      return;
    }

    if (request.url === "/judgment-never") {
      response
        .writeHead(200, { "content-type": "text/html" })
        .end("<title>Restored Tart</title>");
      return;
    }

    if (request.url === "/undo-first") {
      response
        .writeHead(200, { "content-type": "text/html" })
        .end("<title>Undo Gnocchi</title>");
      return;
    }

    if (request.url === "/undo-repeated") {
      response
        .writeHead(200, { "content-type": "text/html" })
        .end("<title>Repeat Paella</title>");
      return;
    }

    if (request.url === "/handoff") {
      response
        .writeHead(200, { "content-type": "text/html" })
        .end("<title>Household Handoff Stew</title>");
      return;
    }

    response
      .writeHead(200, { "content-type": "text/html" })
      .end("<title>One-Pot &amp; Pasta</title>");
  });

  await new Promise<void>((resolve) => {
    sourceServer.listen(0, "127.0.0.1", resolve);
  });
  const address = sourceServer.address();

  if (!address || typeof address === "string") {
    throw new Error(
      "Expected the deterministic Source server to use a TCP port.",
    );
  }

  sourceOrigin = `http://127.0.0.1:${address.port}`;
});

test.afterAll(async () => {
  releaseDelayedTitle();
  await new Promise<void>((resolve, reject) => {
    sourceServer.close((error) => (error ? reject(error) : resolve()));
  });
});

test("members save and share link-only Recipes through the product", async ({
  browser,
}) => {
  const alexContext = await browser.newContext();
  const alexPage = await alexContext.newPage();

  await alexPage.goto("/enter/browser-access-alex");
  await alexPage
    .getByLabel("Source URL")
    .fill("https://recipes.example/older-pasta/?utm_source=share#method");
  await alexPage.getByRole("button", { name: "Save Recipe" }).click();
  await expect(alexPage).toHaveURL(/\/recipes\/\d+$/);
  const olderRecipeUrl = alexPage.url();

  await expect(
    alexPage.getByRole("heading", { name: "older pasta · recipes.example" }),
  ).toBeVisible();
  await expect(alexPage.getByText("Source: recipes.example")).toBeVisible();
  await expect(
    alexPage.getByRole("link", { name: "Open original" }),
  ).toHaveAttribute(
    "href",
    "https://recipes.example/older-pasta/?utm_source=share#method",
  );

  await alexPage.getByRole("link", { name: "Recipe library" }).click();
  await alexPage
    .getByLabel("Source URL")
    .fill("https://recipes.example/newest-soup");
  await alexPage.getByRole("button", { name: "Save Recipe" }).click();
  await alexPage.getByRole("link", { name: "Recipe library" }).click();

  const alexTryCards = alexPage.getByTestId("recipe-card");
  await expect(alexTryCards).toHaveCount(2);
  await expect(alexTryCards.nth(0)).toContainText("newest soup");
  await expect(alexTryCards.nth(1)).toContainText("older pasta");
  await expect(alexPage.getByText("New", { exact: true })).toHaveCount(0);

  const samContext = await browser.newContext();
  const samPage = await samContext.newPage();

  await samPage.goto("/enter/browser-access-sam");
  const samTryCards = samPage.getByTestId("recipe-card");
  await expect(samTryCards).toHaveCount(2);
  await expect(samTryCards.nth(0)).toContainText("newest soup");
  await expect(samPage.getByText("New", { exact: true })).toHaveCount(2);
  await samPage.waitForTimeout(600);
  await expect(samPage.getByText("New", { exact: true })).toHaveCount(2);
  await samPage.getByRole("link", { name: /older pasta/ }).click();
  await expect(
    samPage.getByRole("link", { name: "Open original" }),
  ).toBeVisible();
  await samPage.getByRole("link", { name: "Recipe library" }).click();
  await expect(samPage.getByText("New", { exact: true })).toHaveCount(0);
  await samPage.getByRole("button", { name: "All Recipes" }).click();
  await expect(samPage.getByTestId("recipe-card")).toHaveCount(2);

  await alexPage
    .getByLabel("Source URL")
    .fill("HTTPS://RECIPES.EXAMPLE/older-pasta");
  await alexPage.getByRole("button", { name: "Save Recipe" }).click();
  await expect(alexPage).toHaveURL(olderRecipeUrl);
  await alexPage.getByRole("link", { name: "Recipe library" }).click();
  await expect(alexPage.getByTestId("recipe-card")).toHaveCount(2);

  await Promise.all([alexContext.close(), samContext.close()]);
});

test("Source title processing stays useful while pending and after failure", async ({
  page,
}) => {
  await page.goto("/enter/browser-access-alex");
  await page.getByLabel("Source URL").fill(`${sourceOrigin}/delayed`);
  await page.getByRole("button", { name: "Save Recipe" }).click();

  await expect(
    page.getByRole("heading", { name: /delayed · 127\.0\.0\.1/ }),
  ).toBeVisible();
  await expect(page.getByText("Looking up the Source title…")).toBeVisible();
  await expect(page.getByText("Source: 127.0.0.1")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open original" }),
  ).toHaveAttribute("href", `${sourceOrigin}/delayed`);

  releaseDelayedTitle();
  await expect(
    page.getByRole("heading", { name: "Patient Pasta" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Recipe library" }).click();
  await page.getByLabel("Source URL").fill(`${sourceOrigin}/success`);
  await page.getByRole("button", { name: "Save Recipe" }).click();
  await expect(
    page.getByRole("heading", { name: "One-Pot & Pasta" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Recipe library" }).click();
  await page.getByLabel("Source URL").fill(`${sourceOrigin}/failure`);
  await page.getByRole("button", { name: "Save Recipe" }).click();
  await expect(
    page.getByText("The Source title could not be loaded."),
  ).toBeVisible();
  await expect(page.getByText("Source: 127.0.0.1")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open original" }),
  ).toHaveAttribute("href", `${sourceOrigin}/failure`);
});

test("Cooking is deliberate, shared, repeatable, and ordered by recency", async ({
  browser,
}) => {
  const alexContext = await browser.newContext();
  const alexPage = await alexContext.newPage();

  await alexPage.goto("/enter/browser-access-alex");
  await alexPage.getByLabel("Source URL").fill(`${sourceOrigin}/cooking-one`);
  await alexPage.getByRole("button", { name: "Save Recipe" }).click();
  await expect(
    alexPage.getByRole("heading", { name: "Shared Curry" }),
  ).toBeVisible();

  const sourcePagePromise = alexPage.waitForEvent("popup");
  await alexPage.getByRole("link", { name: "Open original" }).click();
  const sourcePage = await sourcePagePromise;
  await sourcePage.close();
  await alexPage.getByRole("link", { name: "Recipe library" }).click();
  await expect(
    alexPage.getByRole("link", { name: /Shared Curry/ }),
  ).toBeVisible();
  await alexPage.getByRole("button", { name: "Cooked recently" }).click();
  await expect(
    alexPage.getByRole("link", { name: /Shared Curry/ }),
  ).toHaveCount(0);
  await alexPage.getByRole("button", { name: "Try" }).click();

  const samContext = await browser.newContext();
  const samPage = await samContext.newPage();

  await samPage.goto("/enter/browser-access-sam");
  await samPage.getByRole("link", { name: /Shared Curry/ }).click();
  await samPage.getByRole("button", { name: "Confirm cooked" }).click();
  await expect(samPage.getByText("Cooking recorded for today.")).toBeVisible();
  await samPage.getByRole("link", { name: "Recipe library" }).click();
  await expect(samPage.getByRole("link", { name: /Shared Curry/ })).toHaveCount(
    0,
  );
  await samPage.getByRole("button", { name: "All Recipes" }).click();
  await expect(
    samPage.getByRole("link", { name: /Shared Curry/ }),
  ).toBeVisible();

  await samPage.getByLabel("Source URL").fill(`${sourceOrigin}/cooking-two`);
  await samPage.getByRole("button", { name: "Save Recipe" }).click();
  await expect(
    samPage.getByRole("heading", { name: "Recent Soup" }),
  ).toBeVisible();
  await samPage.getByRole("button", { name: "Confirm cooked" }).click();
  await samPage.getByRole("link", { name: "Recipe library" }).click();
  await samPage.getByRole("button", { name: "Cooked recently" }).click();
  await expect(samPage.getByTestId("recipe-card").first()).toContainText(
    "Recent Soup",
  );

  await alexPage.getByRole("button", { name: "All Recipes" }).click();
  await alexPage.getByRole("link", { name: /Shared Curry/ }).click();
  await alexPage.getByRole("button", { name: "Confirm cooked" }).click();
  await alexPage.getByRole("link", { name: "Recipe library" }).click();
  await alexPage.getByRole("button", { name: "Cooked recently" }).click();
  await expect(alexPage.getByTestId("recipe-card").first()).toContainText(
    "Shared Curry",
  );

  await Promise.all([alexContext.close(), samContext.close()]);
});

test("members set and reverse Recipe judgments without losing Cooking history", async ({
  browser,
}) => {
  const alexContext = await browser.newContext();
  const alexPage = await alexContext.newPage();
  const samContext = await browser.newContext();
  const samPage = await samContext.newPage();

  await alexPage.goto("/enter/browser-access-alex");
  await alexPage
    .getByLabel("Source URL")
    .fill(`${sourceOrigin}/judgment-cooked`);
  await alexPage.getByRole("button", { name: "Save Recipe" }).click();
  await expect(
    alexPage.getByRole("heading", { name: "Judgment Risotto" }),
  ).toBeVisible();

  await alexPage.getByRole("button", { name: "Confirm cooked" }).click();
  const cookingJudgment = alexPage.getByRole("region", {
    name: "Cooking judgment",
  });
  await expect(
    cookingJudgment.getByRole("button", { name: "Favorite" }),
  ).toBeVisible();
  await expect(
    cookingJudgment.getByRole("button", { name: "Keep" }),
  ).toBeVisible();
  await expect(
    cookingJudgment.getByRole("button", { name: "Discard" }),
  ).toBeVisible();
  await cookingJudgment.getByRole("button", { name: "Not now" }).click();
  await expect(cookingJudgment).toHaveCount(0);
  await expect(alexPage.getByText("Current judgment: Keep")).toBeVisible();

  await samPage.goto("/enter/browser-access-sam");
  await samPage.getByRole("button", { name: "All Recipes" }).click();
  await samPage.getByRole("link", { name: /Judgment Risotto/ }).click();
  await samPage.getByRole("button", { name: "Confirm cooked" }).click();
  await samPage
    .getByRole("region", { name: "Cooking judgment" })
    .getByRole("button", { name: "Favorite" })
    .click();
  await expect(samPage.getByText("Current judgment: Favorite")).toBeVisible();

  await alexPage.reload();
  await expect(alexPage.getByText("Current judgment: Favorite")).toBeVisible();
  await alexPage.getByRole("link", { name: "Recipe library" }).click();
  await alexPage.getByRole("button", { name: "Favorites" }).click();
  await expect(
    alexPage.getByRole("link", { name: /Judgment Risotto/ }),
  ).toBeVisible();
  await alexPage.getByRole("link", { name: /Judgment Risotto/ }).click();
  await alexPage
    .getByRole("region", { name: "Recipe judgment" })
    .getByRole("button", { name: "Discard" })
    .click();
  await expect(
    alexPage.getByText("Current judgment: Discarded"),
  ).toBeVisible();

  await alexPage.getByRole("link", { name: "Recipe library" }).click();
  await expect(
    alexPage.getByRole("link", { name: /Judgment Risotto/ }),
  ).toHaveCount(0);
  await alexPage.getByRole("button", { name: "Discarded" }).click();
  await expect(
    alexPage.getByRole("link", { name: /Judgment Risotto/ }),
  ).toBeVisible();
  await alexPage.getByRole("button", { name: "All Recipes" }).click();
  await expect(
    alexPage.getByRole("heading", { name: "All Recipes" }),
  ).toBeVisible();
  await expect(
    alexPage.getByRole("link", { name: /Judgment Risotto/ }),
  ).toBeVisible();
  await alexPage.getByRole("button", { name: "Cooked recently" }).click();
  await expect(
    alexPage.getByRole("link", { name: /Judgment Risotto/ }),
  ).toHaveCount(0);

  await samPage.getByRole("link", { name: "Recipe library" }).click();
  await samPage.getByRole("button", { name: "Discarded" }).click();
  await samPage.getByRole("link", { name: /Judgment Risotto/ }).click();
  await samPage
    .getByRole("region", { name: "Recipe judgment" })
    .getByRole("button", { name: "Keep" })
    .click();

  await alexPage.getByRole("button", { name: "Discarded" }).click();
  await expect(
    alexPage.getByRole("heading", { name: "Discarded" }),
  ).toBeVisible();
  await expect(
    alexPage.getByRole("link", { name: /Judgment Risotto/ }),
  ).toHaveCount(0);
  await alexPage.getByRole("button", { name: "All Recipes" }).click();
  await expect(
    alexPage.getByRole("heading", { name: "All Recipes" }),
  ).toBeVisible();
  await expect(
    alexPage.getByRole("link", { name: /Judgment Risotto/ }),
  ).toBeVisible();
  await alexPage.getByRole("button", { name: "Cooked recently" }).click();
  await expect(
    alexPage.getByRole("link", { name: /Judgment Risotto/ }),
  ).toBeVisible();
  await alexPage.getByRole("button", { name: "Discarded" }).click();
  await expect(
    alexPage.getByRole("link", { name: /Judgment Risotto/ }),
  ).toHaveCount(0);

  await alexPage
    .getByLabel("Source URL")
    .fill(`${sourceOrigin}/judgment-never`);
  await alexPage.getByRole("button", { name: "Save Recipe" }).click();
  await expect(
    alexPage.getByRole("heading", { name: "Restored Tart" }),
  ).toBeVisible();
  await alexPage
    .getByRole("region", { name: "Recipe judgment" })
    .getByRole("button", { name: "Discard" })
    .click();
  await alexPage.getByRole("link", { name: "Recipe library" }).click();
  await alexPage.getByRole("button", { name: "Discarded" }).click();
  await alexPage.getByRole("link", { name: /Restored Tart/ }).click();
  await alexPage
    .getByRole("region", { name: "Recipe judgment" })
    .getByRole("button", { name: "Keep" })
    .click();
  await alexPage.getByRole("link", { name: "Recipe library" }).click();
  await expect(
    alexPage.getByRole("link", { name: /Restored Tart/ }),
  ).toBeVisible();

  await Promise.all([alexContext.close(), samContext.close()]);
});

test("members immediately Undo first and repeated Cookings", async ({ page }) => {
  await page.goto("/enter/browser-access-alex");
  await page.getByLabel("Source URL").fill(`${sourceOrigin}/undo-first`);
  await page.getByRole("button", { name: "Save Recipe" }).click();
  await expect(
    page.getByRole("heading", { name: "Undo Gnocchi" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Confirm cooked" }).click();
  await expect(page.getByText("Cooking recorded for today.")).toBeVisible();
  await page.getByRole("button", { name: "Undo Cooking" }).click();
  await expect(page.getByText("Cooking undone.")).toBeVisible();
  await page.getByRole("link", { name: "Recipe library" }).click();
  await expect(page.getByRole("link", { name: /Undo Gnocchi/ })).toBeVisible();

  await page.getByLabel("Source URL").fill(`${sourceOrigin}/undo-repeated`);
  await page.getByRole("button", { name: "Save Recipe" }).click();
  await expect(
    page.getByRole("heading", { name: "Repeat Paella" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirm cooked" }).click();
  await page
    .getByRole("region", { name: "Cooking judgment" })
    .getByRole("button", { name: "Not now" })
    .click();
  await page.getByRole("button", { name: "Confirm cooked" }).click();
  await page.getByRole("button", { name: "Undo Cooking" }).click();
  await expect(page.getByText("Cooking undone.")).toBeVisible();

  await page.getByRole("link", { name: "Recipe library" }).click();
  await expect(page.getByRole("link", { name: /Repeat Paella/ })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Cooked recently" }).click();
  await expect(
    page.getByRole("link", { name: /Repeat Paella/ }),
  ).toBeVisible();
});

test("the persistent two-member loop is comfortable on a representative phone", async ({
  browser,
}) => {
  const alexContext = await browser.newContext();
  const alexPage = await alexContext.newPage();
  const samContext = await browser.newContext();
  const samPage = await samContext.newPage();

  expect(alexPage.viewportSize()).toEqual({ height: 844, width: 390 });

  await alexPage.goto("/enter/browser-access-alex");
  await alexPage.reload();
  await expect(alexPage.getByTestId("active-membership")).toHaveText("Alex");
  await alexPage.getByLabel("Source URL").fill(`${sourceOrigin}/handoff`);
  await alexPage.getByRole("button", { name: "Save Recipe" }).click();
  await expect(
    alexPage.getByRole("heading", { name: "Household Handoff Stew" }),
  ).toBeVisible();

  await samPage.goto("/enter/browser-access-sam");
  await samPage.reload();
  await expect(samPage.getByTestId("active-membership")).toHaveText("Sam");
  await samPage
    .getByRole("link", { name: /Household Handoff Stew/ })
    .click();

  const sourcePagePromise = samPage.waitForEvent("popup");
  await samPage.getByRole("link", { name: "Open original" }).click();
  await (await sourcePagePromise).close();
  await samPage.getByRole("button", { name: "Confirm cooked" }).click();
  await samPage
    .getByRole("region", { name: "Cooking judgment" })
    .getByRole("button", { name: "Favorite" })
    .click();
  await expect(samPage.getByText("Current judgment: Favorite")).toBeVisible();

  await alexPage.getByRole("link", { name: "Recipe library" }).click();
  await alexPage.getByRole("button", { name: "Favorites" }).click();
  await expect(
    alexPage.getByRole("link", { name: /Household Handoff Stew/ }),
  ).toBeVisible();

  const controls = [
    alexPage.getByLabel("Source URL"),
    alexPage.getByRole("button", { name: "Save Recipe" }),
    alexPage.getByRole("button", { name: "Try" }),
    alexPage.getByRole("button", { name: "All Recipes" }),
    alexPage.getByRole("button", { name: "Favorites" }),
    alexPage.getByRole("button", { name: "Cooked recently" }),
    alexPage.getByRole("button", { name: "Discarded" }),
  ];

  for (const control of controls) {
    const box = await control.boundingBox();
    expect(box, "expected a visible mobile control").not.toBeNull();
    expect(box!.height, "expected a comfortable touch target").toBeGreaterThanOrEqual(
      44,
    );
  }

  expect(
    await alexPage.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  await Promise.all([alexContext.close(), samContext.close()]);
});
