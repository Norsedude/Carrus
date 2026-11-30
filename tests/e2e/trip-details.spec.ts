import { expect, test, type Page } from "@playwright/test";
import { buildPublicDemoListing, PUBLIC_DEMO_CATALOG } from "../../src/server/search/providers/public-demo";
import { seedMateo } from "../../scripts/seed";
import { admin } from "../integration/helpers";

// Trips, the reservation page for Carrus Fleet cars (SJC airport pickup),
// directions on the pickup map, and mandatory driver documents.

let fx: Awaited<ReturnType<typeof seedMateo>>;
const SJC = { lat: 37.3639, lng: -121.9289 };
const SJSU = { latitude: 37.3352, longitude: -121.8811 };
const JPEG = Buffer.from(
  "ffd8ffe000104a46494600010100000100010000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffc0000b080001000101011100ffc4001f0000010501010101010100000000000000000102030405060708090a0bffc400b5100002010303020403050504040000017d01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9faffda0008010100003f00fbd3ffd9",
  "hex",
);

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

/** A confirmed Carrus Fleet reservation picked up at SJC, as checkout leaves it. */
async function fleetOrder() {
  const pickupAt = new Date("2026-12-10T18:00:00Z");
  const returnAt = new Date("2026-12-13T18:00:00Z");
  const listing = buildPublicDemoListing(PUBLIC_DEMO_CATALOG[3], { pickupAt, returnAt, coordinates: SJC, timeZone: "America/Los_Angeles" }, null);
  const { data, error } = await admin.from("external_demo_orders").insert({
    customer_id: fx.ids.customer1, provider_key: listing.providerKey, provider_name: listing.providerName, provider_listing_id: listing.providerListingId,
    source_url: listing.sourceUrl!, pickup_at: pickupAt.toISOString(), return_at: returnAt.toISOString(), search_lat: SJC.lat, search_lng: SJC.lng,
    search_radius_miles: 25, listing_snapshot: listing as never, total_cents: listing.price.totalCents, state: "confirmed",
    contact_name: "Casey Customer", contact_phone: "408-555-0101", card_last4: "4242", confirmed_at: new Date().toISOString(),
  }).select("id").single();
  if (error || !data) throw new Error(error?.message);
  await admin.from("external_demo_orders").update({ demo_reference: `CX-${data.id.slice(0, 8).toUpperCase()}` }).eq("id", data.id);
  await admin.from("notifications").insert({
    user_id: fx.ids.customer1, external_order_id: data.id, kind: "booking.confirmed",
    title: "Reservation confirmed: 2024 Hyundai Elantra", body: "Pickup at SJC Rental Car Center.", link: `/external/confirmation/${data.id}`,
  });
  return { id: data.id, ref: `CX-${data.id.slice(0, 8).toUpperCase()}`, total: listing.price.totalCents };
}

test("trips card opens a full reservation page with SJC pickup, directions, documents and messages", async ({ page, context }) => {
  const order = await fleetOrder();
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(SJSU);
  await login(page, "test.customer", "/trips");

  const card = page.getByTestId("trip-row").filter({ hasText: order.ref });
  await expect(card).toContainText("2024 Hyundai Elantra");
  await expect(card).toContainText("SJC Rental Car Center");
  await expect(card).toContainText("2 to do");
  await expect(card).toContainText(`$${(order.total / 100).toFixed(2)}`);

  // One click from the trip card: the page opens at the map and routes from here.
  await card.getByTestId("trip-directions").click();
  await expect(page).toHaveURL(new RegExp(`/external/confirmation/${order.id}#directions$`));
  await expect(page.getByTestId("route-summary")).toContainText("from Your location", { timeout: 20_000 });
  await expect(page.getByTestId("route-summary")).toContainText(/Leave by/);

  await expect(page.getByRole("heading", { name: "Your reservation is confirmed" })).toBeVisible();
  await expect(page.getByTestId("booking-details")).toContainText(order.ref);
  await expect(page.getByTestId("booking-details")).toContainText("Casey Customer");
  await expect(page.getByTestId("host-card")).toContainText("Carrus Fleet");
  await expect(page.getByTestId("pickup-instructions")).toContainText("SJC Rental Car Center");
  await expect(page.getByTestId("payment-line")).toContainText("Visa •••• 4242");
  await expect(page.getByTestId("trip-messages")).toContainText("Reservation confirmed: 2024 Hyundai Elantra");
  await expect(page.locator("main")).not.toContainText(/\bdemo\b/i);

  // Directions from a typed place.
  await page.getByLabel("Start from an address").fill("SFO");
  await page.getByRole("button", { name: "Get directions from this place" }).click();
  await expect(page.getByTestId("route-summary")).toContainText("San Francisco International Airport", { timeout: 20_000 });

  // Driver documents go on the profile and complete the checklist.
  await expect(page.getByTestId("ready-progress")).toHaveText("0 of 2 done");
  await page.getByLabel("Driver's license file").setInputFiles({ name: "license.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(page.getByText("Driver's license saved to your profile.")).toBeVisible();
  await page.getByLabel("Proof of insurance file").setInputFiles({ name: "card.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") });
  await expect(page.getByText("Proof of insurance saved to your profile.")).toBeVisible();
  await expect(page.getByTestId("ready-progress")).toHaveText("2 of 2 done");

  // The documents count everywhere: no required task left in the inbox.
  await page.goto("/inbox");
  await expect(page.getByTestId("profile-task")).toHaveCount(0);
  await expect(page.locator('[data-testid="task-group"]').filter({ hasText: order.ref })).toContainText("All done");
});

test("driver documents are required: the inbox and account page ask for them", async ({ page }) => {
  await login(page, "test.customer", "/inbox");
  await expect(page.getByTestId("profile-task")).toContainText("Add your driver documents");
  await page.getByTestId("profile-task").getByRole("link", { name: /Upload documents/ }).click();
  await expect(page).toHaveURL(/\/account#documents$/);
  await expect(page.getByText("Driver documents required")).toBeVisible();
  // Every account has the card on file, shown under Payment.
  await expect(page.getByTestId("saved-card")).toContainText("Visa •••• 4242");
  const docs = page.getByTestId("driver-documents");
  await expect(docs).toHaveAttribute("data-missing", "2");
  await page.getByLabel("Driver's license file").setInputFiles({ name: "license.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(page.getByText("Driver's license saved to your profile.")).toBeVisible();
  await page.getByLabel("Proof of insurance file").setInputFiles({ name: "insurance.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(page.getByText("Proof of insurance saved to your profile.")).toBeVisible();
  await expect(docs).toHaveAttribute("data-missing", "0");
  await expect(page.getByText("Driver documents required")).toHaveCount(0);
  await page.goto("/inbox");
  await expect(page.getByTestId("profile-task")).toHaveCount(0);
});

test("photo captions stay readable in dark mode", async ({ page }) => {
  await page.goto("/join-the-fleet");
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  const color = await page.locator("figcaption").first().evaluate((el) => getComputedStyle(el).color);
  const [r, g, b] = (color.match(/\d+/g) ?? []).map(Number);
  expect((r + g + b) / 3).toBeGreaterThan(200);
});

test("every trip card can be cancelled: Carrus Fleet and Carrus bookings, with the refund shown", async ({ page }) => {
  fx = await seedMateo(true); // adds RES-TEST-001, a confirmed Carrus booking
  const order = await fleetOrder();
  await login(page, "test.customer", "/trips");

  // The Carrus booking's card also has a Cancel button that opens its panel.
  const native = page.getByTestId("trip-row").filter({ hasText: "RES-TEST-001" });
  await native.getByTestId("trip-cancel").click();
  await expect(page).toHaveURL(/cancel=open#cancel$/);
  await expect(page.getByTestId("cancel-panel")).toHaveAttribute("open", "");
  await expect(page.getByTestId("cancel-preview")).toContainText("Free cancellation");

  // Carrus Fleet: cancel from the card, free more than 24 hours before pickup.
  await page.goto("/trips");
  const card = page.getByTestId("trip-row").filter({ hasText: order.ref });
  await card.getByRole("link", { name: `Cancel reservation ${order.ref}` }).click();
  const total = `$${(order.total / 100).toFixed(2)}`;
  await expect(page.getByTestId("cancel-preview")).toContainText(total);
  await page.getByRole("button", { name: "Cancel reservation" }).click();
  await expect(page.getByTestId("cancel-result")).toContainText("Tick the box");
  await page.getByRole("checkbox", { name: /cannot be undone/ }).check();
  await page.getByRole("button", { name: "Cancel reservation" }).click();
  await expect(page.getByTestId("cancel-result")).toContainText("Reservation cancelled");
  await expect(page.getByRole("heading", { name: "This reservation was cancelled" })).toBeVisible();
  await expect(page.getByTestId("order-cancelled")).toContainText(`refunded ${total} in full`);
  await expect(page.getByTestId("refund-lines")).toContainText(total);
  await expect(page.getByTestId("cancel-panel")).toHaveCount(0);
  await expect(page.getByTestId("get-ready")).toHaveCount(0);
  expect((await admin.from("external_demo_orders").select("state").eq("id", order.id).single()).data?.state).toBe("cancelled");

  // It moves to past trips without a Cancel button, and the inbox has the message.
  await page.goto("/trips");
  const past = page.locator("section", { has: page.getByRole("heading", { name: "Past and cancelled" }) });
  const pastCard = past.getByTestId("trip-row").filter({ hasText: order.ref });
  await expect(pastCard).toContainText("Cancelled");
  await expect(pastCard.getByTestId("trip-cancel")).toHaveCount(0);
  await page.goto("/inbox");
  await expect(page.locator('[data-testid="notification"][data-kind="booking.cancelled"]')).toContainText(`You cancelled ${order.ref}`);
});
