import { expect, test } from "@playwright/test";

test("trial sessions share one Household without exposing other tenants", async ({
  browser,
}) => {
  const alexContext = await browser.newContext();
  const alexPage = await alexContext.newPage();

  await alexPage.goto("/enter/browser-access-alex");
  await expect(alexPage).toHaveURL(/\/$/);
  await expect(alexPage.getByRole("heading", { name: "Try" })).toBeVisible();
  await expect(alexPage.getByTestId("active-membership")).toHaveText("Alex");
  const householdId = await alexPage
    .getByTestId("active-household")
    .getAttribute("data-household-id");

  expect(householdId).toBeTruthy();

  await alexPage.reload();
  await expect(alexPage.getByTestId("active-membership")).toHaveText("Alex");

  await alexPage.goto("/admin");
  await expect(alexPage).toHaveURL(/\/admin\/unauthorized/);

  const samContext = await browser.newContext();
  const samPage = await samContext.newPage();

  await samPage.goto("/enter/browser-access-sam");
  await expect(samPage).toHaveURL(/\/$/);
  await expect(samPage.getByTestId("active-membership")).toHaveText("Sam");
  await expect(samPage.getByTestId("active-household")).toHaveAttribute(
    "data-household-id",
    householdId!,
  );
  await expect(samPage.getByText("Alex and Sam")).toBeVisible();
  await expect(samPage.locator("body")).not.toContainText("Taylor");

  await Promise.all([alexContext.close(), samContext.close()]);
});
