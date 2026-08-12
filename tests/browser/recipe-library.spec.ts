import { expect, test } from "@playwright/test";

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

  const samContext = await browser.newContext();
  const samPage = await samContext.newPage();

  await samPage.goto("/enter/browser-access-sam");
  const samTryCards = samPage.getByTestId("recipe-card");
  await expect(samTryCards).toHaveCount(2);
  await expect(samTryCards.nth(0)).toContainText("newest soup");
  await samPage.getByRole("link", { name: /older pasta/ }).click();
  await expect(samPage.getByRole("link", { name: "Open original" })).toBeVisible();
  await samPage.getByRole("link", { name: "Recipe library" }).click();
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
