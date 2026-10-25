import { test, expect } from "@playwright/test";

test("global search offers a section scope and preserves it in complete results", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Control+k");
  await page
    .getByRole("textbox", { name: "Global search", exact: true })
    .fill("PRIVATE CREDIT");
  const response = page.waitForResponse(
    (r) =>
      r.url().includes("/api/events?") &&
      r.url().includes("domain=private-credit"),
  );
  await page
    .getByRole("combobox", { name: "Search section" })
    .selectOption("private-credit");
  expect((await response).ok()).toBe(true);
  await page.getByRole("link", { name: /View all matching results/ }).click();
  await expect(
    page.getByRole("heading", { name: "Private Credit", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Search intelligence" }),
  ).toHaveValue("PRIVATE CREDIT");
  expect(new URL(page.url()).searchParams.get("period")).toBe("all");
});
