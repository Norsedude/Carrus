import { expect, test, type Page } from "@playwright/test";
import { seedMateo } from "../../scripts/seed";
import { admin } from "../integration/helpers";

// Calendar date picking, fuel types and whole-card links (Mateo fixture profile, local Supabase).
const SEARCH = "/search?location=SJC&pickup=2026-12-10T10:00&return=2026-12-13T10:00";
let fx: Awaited<ReturnType<typeof seedMateo>>;

test.beforeEach(async ({ page }) => {
  fx = await seedMateo(false);
  await page.addInitScript(() => window.localStorage.clear());
});

const card = (page: Page, code: string) => page.locator(`[data-testid="vehicle-card"][data-code="${code}"]`);

test("clicking anywhere on a result card opens the same page as Reserve", async ({ page }) => {
  await page.goto(SEARCH);
  const reserveHref = await card(page, "CAR-002").getByTestId("reserve").getAttribute("href");
  expect(reserveHref).toContain(`/vehicles/${fx.vehicles["CAR-002"]}`);
  await expect(card(page, "CAR-002").getByRole("link", { name: /View details/ })).toHaveCount(0);
  // Click where the car's name is: the stretched Reserve link covers the card and
  // takes the click (force: click those coordinates even though the link is on top).
  await card(page, "CAR-002").getByTestId("card-name").click({ force: true });
  await expect(page).toHaveURL(new RegExp(`/vehicles/${fx.vehicles["CAR-002"]}\\?`));
});

test("pickup and return days can be picked on the vehicle calendar, keeping the chosen times", async ({ page }) => {
  // Times other than the 10:00 default must carry over to the picked days.
  await page.goto(`/vehicles/${fx.vehicles["CAR-002"]}?pickup=2026-12-10T14:30&return=2026-12-13T09:00&location=SJC`);
  const days = page.locator('[data-status="available"] button');
  await expect(days.first()).toBeVisible();
  const count = await days.count();
  expect(count).toBeGreaterThan(3);
  const startCell = page.locator('[data-status="available"]').nth(1);
  const endCell = page.locator('[data-status="available"]').nth(3);
  const start = await startCell.getAttribute("data-date");
  const end = await endCell.getAttribute("data-date");

  await startCell.getByRole("button").click();
  await expect(page.getByTestId("calendar-hint")).toContainText("Now choose your return day");
  await endCell.getByRole("button").click();

  await expect.poll(() => new URL(page.url()).searchParams.get("pickup")).toBe(`${start}T14:30`);
  expect(new URL(page.url()).searchParams.get("return")).toBe(`${end}T09:00`);
  await expect(page.getByLabel("Pickup date and time")).toHaveValue(`${start}T14:30`);
  await expect(page.getByLabel("Return date and time")).toHaveValue(`${end}T09:00`);
  await expect(page.getByTestId("headline-total")).toBeVisible();

  // Paging months keeps the trip and moves the calendar.
  await page.getByRole("button", { name: "Later months" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("cal")).toBe("2027-01");
  expect(new URL(page.url()).searchParams.get("pickup")).toBe(`${start}T14:30`);
  await expect(page.getByText("February 2027")).toBeVisible();
});

test("fuel type: shown on results and the listing, and filterable", async ({ page }) => {
  await admin.from("vehicles").update({ fuel_type: "electric" }).eq("id", fx.vehicles["CAR-002"]);
  await page.goto(SEARCH);
  await expect(card(page, "CAR-002").getByTestId("fuel-badge")).toHaveText("Electric (EV)");

  await page.goto(`${SEARCH}&fuel=electric`);
  const cards = page.getByTestId("vehicle-card");
  await expect(cards.first()).toBeVisible();
  for (const fuel of await cards.evaluateAll((els) => els.map((el) => el.getAttribute("data-fuel")))) expect(fuel).toBe("electric");
  await expect(page.getByTestId("filter-fuel-electric")).toBeChecked();

  await card(page, "CAR-002").getByTestId("reserve").click();
  await expect(page.getByTestId("fuel-art")).toHaveAttribute("data-fuel", "electric");
  await expect(page.getByTestId("fuel-art")).toContainText("Electric vehicle (EV)");
});

test("review and checkout pages: new days re-price the same car and stay on the same step", async ({ page }) => {
  await page.goto(`/vehicles/${fx.vehicles["CAR-002"]}?pickup=2026-12-10T10:00&return=2026-12-13T10:00&location=SJC`);
  await page.getByRole("button", { name: "Reserve this vehicle" }).click();
  await expect(page).toHaveURL(/\/booking\/[0-9a-f-]{36}$/);
  const firstQuote = new URL(page.url()).pathname;

  // Review page: pick a different range on its calendar.
  const days = page.getByTestId("booking-dates").locator('[data-status="available"]');
  await expect(days.first()).toBeVisible();
  const start = await days.nth(1).getAttribute("data-date");
  const end = await days.nth(2).getAttribute("data-date");
  await days.nth(1).getByRole("button").click();
  await days.nth(2).getByRole("button").click();
  await expect.poll(() => new URL(page.url()).pathname).not.toBe(firstQuote);
  await expect(page).toHaveURL(/\/booking\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("booking-dates")).toContainText(new Date(`${start}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }));

  // Checkout page: same calendar; new days keep the renter on checkout.
  await page.getByRole("link", { name: "Continue to checkout" }).click();
  await expect(page).toHaveURL(/\/checkout\/[0-9a-f-]{36}$/);
  const checkoutQuote = new URL(page.url()).pathname;
  const cdays = page.getByTestId("booking-dates").locator('[data-status="available"]');
  await cdays.nth(4).getByRole("button").click();
  await cdays.nth(6).getByRole("button").click();
  await expect.poll(() => new URL(page.url()).pathname).not.toBe(checkoutQuote);
  await expect(page).toHaveURL(/\/checkout\/[0-9a-f-]{36}$/);
  expect(end).not.toBeNull();
  // A fresh checkout form for the new quote, ready to pay.
  await expect(page.getByRole("button", { name: /^Pay / })).toBeVisible();
});

test("admin: listings show the fuel type and can be filtered by it", async ({ page }) => {
  await admin.from("vehicles").update({ fuel_type: "electric" }).eq("id", fx.vehicles["CAR-002"]);
  await page.goto("/login?next=/admin/listings");
  await page.getByLabel("Email").fill("test.admin@carrus.test");
  await page.getByLabel("Password").fill("Test#1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/listings/);
  const row = (code: string) => page.locator(`[data-testid="listing-row"][data-code="${code}"]`);
  await expect(row("CAR-002").getByTestId("fuel-badge")).toHaveText("Electric (EV)");
  await expect(row("CAR-001").getByTestId("fuel-badge")).toHaveText("Gas");

  await page.getByTestId("fuel-filter").getByRole("link", { name: /Electric/ }).click();
  await expect(page).toHaveURL(/fuel=electric/);
  await expect(row("CAR-002")).toBeVisible();
  await expect(row("CAR-001")).toHaveCount(0);
});
