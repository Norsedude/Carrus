import { expect, test, type Page } from "@playwright/test";
import { createQuote, submitCheckout } from "../../src/server/booking/service";
import { seedMateo } from "../../scripts/seed";
import { MATEO, admin } from "../integration/helpers";

let fx: Awaited<ReturnType<typeof seedMateo>>;

test.beforeEach(async ({ page }) => {
  fx = await seedMateo(false);
  await page.addInitScript(() => window.localStorage.clear());
});

async function login(page: Page, name: string, next = "/") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(`${name}@carrus.test`);
  await page.getByLabel("Password").fill("Test#1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("link", { name: "Account", exact: true })).toBeVisible();
}
async function book(code = "CAR-001") {
  const q = await createQuote(admin, { vehicleId: fx.vehicles[code], pickupAt: MATEO.pickup, returnAt: MATEO.ret, userId: fx.ids.customer1 });
  if (!q.ok) throw new Error(q.code);
  const out = await submitCheckout(admin, { userId: fx.ids.customer1, quoteId: q.quoteId, idempotencyKey: crypto.randomUUID(), cardNumber: "4242424242424242", contactName: "Casey Customer", contactPhone: "408-555-0101" });
  if (out.status !== "confirmed") throw new Error(out.status);
  return out.bookingId;
}

test("trips: cards, map and trip planner with a fuel estimate, then cancel for a full refund", async ({ page }) => {
  const id = await book();
  await login(page, "test.customer", "/trips");
  await expect(page.locator(".trip-map")).toBeVisible();
  await page.getByTestId("trip-row").first().click();
  await expect(page.getByRole("heading", { name: "Plan your trip" })).toBeVisible();
  await page.getByLabel("Add a stop").fill("Palo");
  await page.getByRole("option", { name: /Palo Alto/ }).click();
  await expect(page.getByTestId("trip-planner")).toContainText("Palo Alto, CA");
  const estimate = page.getByTestId("trip-estimate");
  await expect(estimate).toContainText("Fuel");
  await expect(estimate).toContainText("Trip total");
  await expect(estimate).not.toContainText("$240.00 ");

  await page.getByText("Cancel reservation").first().click();
  await expect(page.getByTestId("cancel-preview")).toContainText("$240.00");
  await page.getByRole("checkbox", { name: /cannot be undone/ }).check();
  await page.getByRole("button", { name: "Cancel reservation" }).click();
  await expect(page.getByTestId("cancel-result")).toContainText("Reservation cancelled");
  await expect(page.getByText(/Refund: \$240\.00/)).toBeVisible();
  expect((await admin.from("bookings").select("state").eq("id", id).single()).data?.state).toBe("cancelled");
});

test("partner cancels a reservation with a reason", async ({ page }) => {
  const id = await book();
  await login(page, "test.partner", `/partner/reservations/${id}`);
  await page.getByText("Cancel reservation").first().click();
  await page.getByLabel(/Reason/).fill("Car failed inspection");
  await page.getByRole("checkbox", { name: /cannot be undone/ }).check();
  await page.getByRole("button", { name: "Cancel reservation" }).click();
  await expect(page.getByTestId("cancel-result")).toContainText("Reservation cancelled");
  expect((await admin.from("bookings").select("cancelled_by, cancellation_reason").eq("id", id).single()).data).toEqual({ cancelled_by: "partner", cancellation_reason: "Car failed inspection" });
});

test("search outside the Bay Area is accepted", async ({ page }) => {
  await page.goto("/search?location=Austin%2C%20TX&pickup=2026-12-10T10:00&return=2026-12-13T10:00");
  await expect(page.getByTestId("result-count")).toBeVisible();
  await expect(page.getByText("couldn't find that place")).toHaveCount(0);
  await expect(page.getByText(/Austin, TX/).first()).toBeVisible();
});

test("demo page signs in as the demo partner", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByTestId("demo-password").first()).toHaveText(/^Demo-/);
  await page.getByTestId("demo-partner").getByRole("button", { name: "Sign in as partner" }).click();
  await expect(page).toHaveURL(/\/partner$/);
  await expect(page.locator('[data-testid="fleet-row"]')).toHaveCount(3);
});

test("profile photo upload shows in the header", async ({ page }) => {
  await login(page, "test.customer", "/account");
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4b20000000049454e44ae426082", "hex");
  await page.getByLabel("Profile photo", { exact: true }).setInputFiles({ name: "me.png", mimeType: "image/png", buffer: png });
  await expect(page.getByText("Profile photo updated.")).toBeVisible();
  await expect(page.locator('header a[aria-label="Account"] img')).toHaveAttribute("src", /\/storage\/v1\/object\/public\/avatars\//);
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.getByText("Profile photo removed.")).toBeVisible();
});

test("fleet landing page shows listings and clearly labeled sample reviews", async ({ page }) => {
  await page.goto("/join-the-fleet");
  await expect(page.getByRole("heading", { name: /Your car, working/ })).toBeVisible();
  await expect(page.getByTestId("sample-reviews-note")).toContainText("not real customers");
  await expect(page.locator("figure img")).toHaveCount(6);
});
