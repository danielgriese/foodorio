import { expect, test } from "@playwright/test";

// The member name shows in the desktop side navigation.
test.use({ viewport: { height: 900, width: 1280 }, isMobile: false, hasTouch: false });

test.setTimeout(180_000);

test("trial sessions share one Household without exposing other tenants", async ({
  browser,
}) => {
  const alexContext = await browser.newContext();
  const alexPage = await alexContext.newPage();

  await alexPage.goto("/enter/browser-access-alex");
  await expect(alexPage).toHaveURL(/\/$/);
  await expect(alexPage.getByTestId("active-membership")).toHaveText("Alex");
  const householdId = await alexPage
    .getByTestId("active-household")
    .getAttribute("data-household-id");

  expect(householdId).toBeTruthy();

  await alexPage.reload();
  await expect(alexPage.getByTestId("active-membership")).toHaveText("Alex");

  await alexPage.goto("/admin");
  // The admin bundle compiles on first visit in dev.
  await expect(alexPage).toHaveURL(/\/admin\/unauthorized/, { timeout: 90_000 });

  const samContext = await browser.newContext();
  const samPage = await samContext.newPage();

  await samPage.goto("/enter/browser-access-sam");
  await expect(samPage).toHaveURL(/\/$/);
  await expect(samPage.getByTestId("active-membership")).toHaveText("Sam");
  await expect(samPage.getByTestId("active-household")).toHaveAttribute(
    "data-household-id",
    householdId!,
  );
  // The interface shows in the member's language. Other journeys change it, so
  // this one sets its own.
  const language = await samPage.request.post("/api/graphql", {
    data: { query: "mutation { setMyLanguage(language: DE) }" },
  });
  expect(await language.json()).toEqual({ data: { setMyLanguage: "DE" } });
  await samPage.goto("/household");
  const members = samPage.getByRole("region", { name: /mitglieder/i });
  await expect(members.getByText("Alex", { exact: true })).toBeVisible();
  await expect(members.getByText("Sam", { exact: true })).toBeVisible();
  await expect(samPage.locator("body")).not.toContainText("Taylor");

  await Promise.all([alexContext.close(), samContext.close()]);
});
