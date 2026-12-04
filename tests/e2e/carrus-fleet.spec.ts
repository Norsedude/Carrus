import { expect, test, type Page } from "@playwright/test";
import { seedMateo } from "../../scripts/seed";

// Carrus Fleet (public demo listings) booked end to end like any listing.
// These need the dev server started with PUBLIC_DEMO_LISTINGS=true and reach
// Wikimedia Commons for photos, so they run only when PUBLIC_DEMO_E2E=1:
//   PUBLIC_DEMO_LISTINGS=true npm run dev   (in one terminal)
//   PUBLIC_DEMO_E2E=1 npx playwright test tests/e2e/carrus-fleet.spec.ts
test.skip(process.env.PUBLIC_DEMO_E2E !== "1", "needs PUBLIC_DEMO_LISTINGS=true on the dev server");

const SEARCH = "/search?location=SJC&pickup=2026-12-10T10:00&return=2026-12-13T10:00&radius=any";

test.beforeEach(async ({ page }) => {
  await seedMateo(false);
  await page.addInitScript(() => window.localStorage.clear());
});

async function login(page: Page, name: string) {
  await page.goto("/login?next=/");
  await page.getByLabel("Email").fill(`${name}@carrus.test`);
  await page.getByLabel("Password").fill("Test#1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("link", { name: "Account", exact: true })).toBeVisible();
}

/** The first Carrus Fleet result: a public demo listing, booked through external checkout. */
function fleetCard(page: Page) {
  return page.locator('[data-testid="vehicle-card"]').filter({ has: page.getByTestId("listed-by").getByText("Carrus Fleet") }).first();
}

/** Click two open days on the checkout calendar and wait for checkout to reload with them. */
async function pickDates(page: Page, startIndex: number, endIndex: number) {
  const days = page.getByTestId("checkout-dates").locator('[data-status="available"]');
  const start = await days.nth(startIndex).getAttribute("data-date");
  const end = await days.nth(endIndex).getAttribute("data-date");
  await days.nth(startIndex).getByRole("button").click();
  await days.nth(endIndex).getByRole("button").click();
  await expect.poll(() => new URL(page.url()).searchParams.get("pickup") ?? page.url()).toContain(start!);
  return { start: start!, end: end! };
}

test("guest: a Carrus Fleet card goes straight to checkout, dates change on the calendar, then it books", async ({ page }) => {
  await page.goto(SEARCH);
  const card = fleetCard(page);
  await expect(card).toBeVisible();
  // Booked like any listing: one Reserve button, no demo label, no separate listing page.
  await expect(card.getByText("Demo", { exact: true })).toHaveCount(0);
  await expect(card.getByTestId("reserve")).toHaveText(/^Reserve/);
  expect(await card.getByTestId("reserve").getAttribute("href")).toMatch(/^\/external\/checkout\/new\?/);
  await expect(card.getByTestId("fuel-badge")).toBeVisible();

  // A click on the card itself (here, its name) reserves.
  await card.getByTestId("card-name").click({ force: true });
  await expect(page).toHaveURL(/\/external\/checkout\/new\?/);
  await expect(page.getByTestId("checkout-dates")).toBeVisible();
  await expect(page.getByTestId("fuel-art")).toBeVisible();
  const before = await page.getByTestId("checkout-summary").textContent();

  // Pick a longer trip on the calendar: checkout reloads with the new dates and price.
  const { start, end } = await pickDates(page, 2, 8);
  expect(new URL(page.url()).searchParams.get("return")).toBe(`${end}T10:00`);
  await expect(page.getByTestId("checkout-summary")).not.toHaveText(before ?? "");
  expect(start < end).toBe(true);

  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^Pay / }).click();
  await expect(page).toHaveURL(/\/external\/confirmation\//);
});

test("signed in: the order page offers new dates (a fresh order) and month paging stays on the order", async ({ page }) => {
  await login(page, "test.customer");
  await page.goto(SEARCH);
  await fleetCard(page).getByTestId("reserve").click();
  await expect(page).toHaveURL(/\/external\/checkout\/[0-9a-f-]{36}\?/);
  const firstOrder = new URL(page.url()).pathname;

  // Paging months does not start a new order.
  await page.getByRole("button", { name: "Later months" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("cal")).toMatch(/^\d{4}-\d{2}$/);
  expect(new URL(page.url()).pathname).toBe(firstOrder);

  // New dates re-quote the car as a fresh order.
  const later = new URL(page.url()).searchParams.get("cal")!;
  await page.getByRole("button", { name: "Earlier months" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("cal")).not.toBe(later);
  await expect(page.getByTestId("calendar-hint")).toContainText("Tap a day");
  const days = page.getByTestId("checkout-dates").locator('[data-status="available"]');
  await days.nth(3).getByRole("button").click();
  await days.nth(5).getByRole("button").click();
  await expect.poll(() => new URL(page.url()).pathname).not.toBe(firstOrder);
  await expect(page).toHaveURL(/\/external\/checkout\/[0-9a-f-]{36}/);

  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^Pay / }).click();
  await expect(page).toHaveURL(/\/external\/confirmation\//);
});

test("the old demo listing page now leads to booking", async ({ page }) => {
  // With trip details: straight to checkout for that car.
  await page.goto("/demo-source/PUB-FORD-MUSTANG?location=SJC&pickup=2026-12-10T10:00&return=2026-12-13T10:00");
  await expect(page).toHaveURL(/\/external\/checkout\/new\?.*listingId=PUB-FORD-MUSTANG/);
  // Without: a search for that model.
  await page.goto("/demo-source/PUB-FORD-MUSTANG");
  await expect(page).toHaveURL(/\/search\?.*make=Ford.*model=Mustang/);
});
