import { createServer, type Server } from "node:http";

import { expect, test } from "@playwright/test";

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

    response
      .writeHead(200, { "content-type": "text/html" })
      .end("<title>One-Pot &amp; Pasta</title>");
  });

  await new Promise<void>((resolve) => {
    sourceServer.listen(0, "127.0.0.1", resolve);
  });
  const address = sourceServer.address();

  if (!address || typeof address === "string") {
    throw new Error("Expected the deterministic Source server to use a TCP port.");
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
  await alexPage.getByLabel("Source URL").fill(
    "https://recipes.example/older-pasta/?utm_source=share#method",
  );
  await alexPage.getByRole("button", { name: "Save Recipe" }).click();
  await expect(alexPage).toHaveURL(/\/recipes\/\d+$/);
  const olderRecipeUrl = alexPage.url();

  await expect(
    alexPage.getByRole("heading", { name: "older pasta · recipes.example" }),
  ).toBeVisible();
  await expect(alexPage.getByText("Source: recipes.example")).toBeVisible();
  await expect(alexPage.getByRole("link", { name: "Open original" })).toHaveAttribute(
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
  await expect(samPage.getByRole("link", { name: "Open original" })).toBeVisible();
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

  await expect(page.getByRole("heading", { name: /delayed · 127\.0\.0\.1/ })).toBeVisible();
  await expect(page.getByText("Looking up the Source title…")).toBeVisible();
  await expect(page.getByText("Source: 127.0.0.1")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open original" })).toHaveAttribute(
    "href",
    `${sourceOrigin}/delayed`,
  );

  releaseDelayedTitle();
  await expect(page.getByRole("heading", { name: "Patient Pasta" })).toBeVisible();

  await page.getByRole("link", { name: "Recipe library" }).click();
  await page.getByLabel("Source URL").fill(`${sourceOrigin}/success`);
  await page.getByRole("button", { name: "Save Recipe" }).click();
  await expect(
    page.getByRole("heading", { name: "One-Pot & Pasta" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Recipe library" }).click();
  await page.getByLabel("Source URL").fill(`${sourceOrigin}/failure`);
  await page.getByRole("button", { name: "Save Recipe" }).click();
  await expect(page.getByText("The Source title could not be loaded.")).toBeVisible();
  await expect(page.getByText("Source: 127.0.0.1")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open original" })).toHaveAttribute(
    "href",
    `${sourceOrigin}/failure`,
  );
});
