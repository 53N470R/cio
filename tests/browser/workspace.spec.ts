import { test, expect } from "@playwright/test";
test("real intelligence flow, domain navigation and bookmarks persist", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "CIO Command Center", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".stat-grid")).toBeVisible();
  await expect(page.locator(".event-headline").first()).toBeVisible();
  const headline = await page.locator(".event-headline").first().innerText();
  await page.locator(".event-headline").first().click();
  await expect(
    page.getByRole("heading", { name: headline, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Evidence & verification" }),
  ).toBeVisible();
  const bookmark = page.locator(".detail-meta");
  if (
    await bookmark
      .getByRole("button", { name: "Remove bookmark", exact: true })
      .isVisible()
  )
    await bookmark
      .getByRole("button", { name: "Remove bookmark", exact: true })
      .click();
  await expect(
    bookmark.getByRole("button", {
      name: "Bookmark intelligence",
      exact: true,
    }),
  ).toBeVisible();
  await bookmark
    .getByRole("button", { name: "Bookmark intelligence", exact: true })
    .click();
  await expect(
    bookmark.getByRole("button", { name: "Remove bookmark", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Saved Intelligence", exact: true })
    .click();
  await expect(
    page.locator(".event-headline").filter({ hasText: headline }),
  ).toBeVisible();
  await page.locator('nav a[title="Global Intelligence"]').click();
  await expect(
    page.getByRole("heading", { name: "Global Intelligence", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Event status", exact: true })
    .selectOption("completed");
  await expect(
    page.locator(".event-status").filter({ hasText: "announced" }),
  ).toHaveCount(0);
  const notifications = await request.get("/api/notifications");
  expect(notifications.status()).toBe(200);
  expect(errors).toEqual([]);
});
test("theme and terminal mode persist across reload and watchlists save in the database", async ({
  page,
  request,
}) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await page
    .getByRole("button", { name: "Terminal", exact: true })
    .last()
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "terminal");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "terminal");
  await expect
    .poll(async () => await (await request.get("/api/preferences")).json())
    .toMatchObject({ theme: "light", mode: "terminal" });
  await page.getByRole("link", { name: "Watchlists", exact: true }).click();
  await page.getByLabel("Institution, entity or theme").fill("Mubadala");
  await page.getByRole("button", { name: "Add watch", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Remove watch Mubadala" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Remove watch Mubadala" }).click();
  await expect(
    page.getByRole("button", { name: "Remove watch Mubadala" }),
  ).toHaveCount(0);
});
test("search, FX and WTI history and mobile navigation are usable", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("textbox", { name: "Global search", exact: true })
    .fill("investment");
  await expect(page.locator(".search-results")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/commodities-fx");
  await expect(page.locator(".chart-canvas")).toBeVisible({ timeout: 25000 });
  await page
    .getByRole("combobox", { name: "Chart series" })
    .selectOption("INR");
  await expect(page.locator(".chart-canvas")).toBeVisible();
  const oilResponse = page.waitForResponse(
    (r) => r.url().includes("/api/market?") && r.url().includes("currency=WTI"),
  );
  await page
    .getByRole("combobox", { name: "Chart series" })
    .selectOption("WTI");
  const oil = await (await oilResponse).json();
  expect(oil.provider).toBe("U.S. Energy Information Administration");
  expect(oil.points.length).toBeGreaterThan(0);
  await expect(page.locator(".chart-canvas")).toBeVisible();
  await expect(page.getByText("DAILY SPOT · USD/BARREL")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.locator('nav a[title="GCC Intelligence"]').click();
  await expect(
    page.getByRole("heading", { name: "GCC Intelligence", exact: true }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
});
test("installable shell never puts private API or pages in offline caches", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    return (
      await Promise.all(
        keys.map(async (k) =>
          (await (await caches.open(k)).keys()).map(
            (r) => new URL(r.url).pathname,
          ),
        ),
      )
    ).flat();
  });
  expect(cached).toContain("/offline.html");
  expect(cached.some((p) => p.startsWith("/api/") || p === "/")).toBe(false);
  await context.setOffline(true);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your research desk is offline." }),
  ).toBeVisible();
  await context.setOffline(false);
});
