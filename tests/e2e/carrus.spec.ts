import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createQuote, submitCheckout } from "../../src/server/booking/service";
import { seedMateo } from "../../scripts/seed";
import { MATEO, admin } from "../integration/helpers";
import { JPEG, PDF } from "./docs";

// End-to-end acceptance tests through the real pages (Mateo fixture profile).
const SEARCH = "/search?location=SJC&pickup=2026-12-10T10:00&return=2026-12-13T10:00";
let fx: Awaited<ReturnType<typeof seedMateo>>;

test.beforeEach(async () => {
  fx = await seedMateo(false);
});

async function login(page: Page, name: string) {
  await page.getByLabel("Email").fill(`${name}@carrus.test`);
  await page.getByLabel("Password").fill("Test#1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("link", { name: "Account", exact: true })).toBeVisible();
}
async function signOut(page: Page) {
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
}
const card = (page: Page, code: string) => page.locator(`[data-testid="vehicle-card"][data-code="${code}"]`);
const bookingCount = async () => (await admin.from("bookings").select("id")).data?.length ?? -1;

async function fillCheckout(page: Page, number: string) {
  await page.getByLabel("Full name").fill("Casey Customer");
  await page.getByLabel("Mobile phone").fill("408-555-0101");
  // The demo card on file is the default; typed test cards are the other option.
  await page.getByLabel("Use a different test card").check();
  await page.getByLabel("Card number").fill(number);
  await page.getByLabel("Expiry (MM/YY)").fill("12/30");
  await page.getByLabel("Security code").fill("123");
  await page.getByLabel("Billing ZIP").fill("95123");
  await page.getByRole("checkbox").check();
}

test.describe("search", () => {
  test("TC-S01: home search returns the four vehicles with full totals", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Where").fill("SJC");
    await page.getByRole("button", { name: "Pickup", exact: true }).click();
    const picker = page.getByRole("dialog");
    await picker.getByRole("button", { name: "Thursday, December 10, 2026" }).click();
    await picker.getByLabel("Pickup time", { exact: true }).selectOption("10:00");
    await picker.getByRole("button", { name: "Choose return" }).click();
    await expect(picker).toHaveAccessibleName("Return date and time");
    await picker.getByRole("button", { name: "Sunday, December 13, 2026" }).click();
    await picker.getByLabel("Return time", { exact: true }).selectOption("10:00");
    await picker.getByRole("button", { name: "Apply" }).click();
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByTestId("result-count")).toHaveText("4 vehicles found");
    const totals = { "CAR-001": "$240.00", "CAR-002": "$270.00", "CAR-003": "$210.00", "CAR-004": "$330.00" };
    for (const [code, total] of Object.entries(totals)) {
      await expect(card(page, code).getByTestId("card-total")).toHaveText(total);
    }
  });

  test("TC-S02: revised dates show only CAR-002", async ({ page }) => {
    await page.goto("/search?location=SJC&pickup=2026-12-14T10:00&return=2026-12-17T10:00");
    await expect(page.getByTestId("result-count")).toHaveText("1 vehicle found");
    await expect(card(page, "CAR-002")).toBeVisible();
  });

  test("TC-S03 / TC-S04: empty location and return-before-pickup are blocked with messages", async ({ page }) => {
    // A direct search URL can still contain criteria the calendar won't offer.
    await page.goto("/search?location=&pickup=2026-12-13T10:00&return=2026-12-10T10:00");
    await expect(page.getByText("Enter a pickup location")).toBeVisible();
    await expect(page.getByText("Return must be after pickup")).toBeVisible();
    await expect(page.getByTestId("vehicle-card")).toHaveCount(0);
  });

  test("filters: seven-seat filter keeps the Explorer; invalid seats restores the last valid value", async ({ page }) => {
    await page.goto(SEARCH);
    const seats = page.getByLabel("Minimum seats");
    await seats.fill("16");
    await seats.blur();
    await expect(page.getByText("Enter a whole number from 1 to 15")).toBeVisible();
    await expect(seats).toHaveValue("1");
    // TC-FR03: an invalid value keeps the results and shows the message (no search runs).
    await seats.fill("2.5");
    await seats.press("Enter");
    await expect(page.getByText("Enter a whole number from 1 to 15")).toBeVisible();
    await expect(seats).toHaveValue("1");
    await expect(page.getByTestId("result-count")).toHaveText("4 vehicles found");
    // Valid changes apply on their own: no Apply button.
    await expect(page.getByRole("button", { name: "Apply" })).toHaveCount(0);
    await seats.fill("7");
    await seats.blur();
    await expect(page.getByTestId("result-count")).toHaveText("1 vehicle found");
    await expect(page).toHaveURL(/seats=7/);
    await expect(card(page, "CAR-004")).toBeVisible();
    await page.getByRole("button", { name: "Clear all" }).click();
    await expect(page.getByTestId("result-count")).toHaveText("4 vehicles found");
    await expect(seats).toHaveValue("1");
  });

  test("filters apply automatically; more radius choices; the specific vehicle section starts closed; cards say who lists the car", async ({ page }) => {
    await page.goto(SEARCH);
    const filters = page.getByTestId("filters-form");
    // Changing a filter brings the page back to the top of the results.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await filters.getByText("SUV", { exact: true }).click();
    await expect(page).toHaveURL(/type=SUV/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.getByTestId("vehicle-card")).not.toHaveCount(4);
    await filters.getByText("SUV", { exact: true }).click();
    await expect(page.getByTestId("result-count")).toHaveText("4 vehicles found");

    for (const r of [5, 10, 25, 50, 100, 200, 300, 500]) await expect(filters.getByRole("button", { name: `${r} mi`, exact: true })).toBeAttached();
    await filters.getByRole("button", { name: "100 mi", exact: true }).click();
    await expect(page).toHaveURL(/radius=100/);
    await expect(filters.getByRole("button", { name: "100 mi", exact: true })).toHaveAttribute("aria-pressed", "true");
    // The slider snaps to its stops; its top end is "500+", no distance limit.
    const radiusBox = filters.getByRole("textbox", { name: "Search radius" });
    await expect(radiusBox).toHaveValue("100");
    await filters.getByRole("slider", { name: "Search radius slider" }).focus();
    await page.keyboard.press("End");
    await expect(radiusBox).toHaveValue("");
    await expect(radiusBox).toHaveAttribute("placeholder", "500+");
    await expect(page).toHaveURL(/radius=any/);
    await expect(page.getByTestId("result-count")).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(radiusBox).toHaveValue("500");
    await expect(page).toHaveURL(/radius=500/);
    // An exact distance can be typed; a bad one is explained and not searched.
    await radiusBox.fill("37");
    await expect(page).toHaveURL(/radius=37/);
    await radiusBox.fill("900");
    await expect(filters.getByText(/Enter whole miles from 1 to 500/)).toBeVisible();
    await radiusBox.blur();
    await expect(radiusBox).toHaveValue("37");

    // Price: the slider snaps to $10 steps and "$300+"; a typed amount is used exactly.
    const dailyBox = filters.getByRole("textbox", { name: "Max per day" });
    await expect(dailyBox).toHaveValue("");
    await filters.getByRole("slider", { name: "Max per day slider" }).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(dailyBox).toHaveValue("290");
    await expect(page).toHaveURL(/maxDaily=290/);
    await dailyBox.fill("145");
    await expect(page).toHaveURL(/maxDaily=145/);
    await dailyBox.fill("");
    await expect(page).toHaveURL(/maxDaily=any/);

    const specific = filters.locator("details", { has: page.getByText("Specific vehicle", { exact: true }) });
    await expect(specific).not.toHaveAttribute("open", "");
    await expect(filters.getByLabel("Make")).toBeHidden();
    await filters.getByText("Specific vehicle", { exact: true }).click();
    await filters.getByLabel("Make").fill("Ford");
    await expect(page).toHaveURL(/make=Ford/, { timeout: 5000 });

    await expect(page.getByTestId("listed-by").first()).toContainText("Listed by");

    // Sort is folded to one button until opened, and folds again after choosing.
    const sortPanel = page.getByTestId("sort-panel");
    const sorts = page.getByRole("navigation", { name: "Sort results" });
    await expect(sorts).toBeHidden();
    await sortPanel.getByText(/Sort: Lowest total/).click();
    for (const name of ["Lowest total", "Highest total", "Lowest daily rate", "Highest daily rate", "Closest", "Newest", "Most seats"]) {
      await expect(sorts.getByRole("link", { name, exact: true })).toBeVisible();
    }
    await sorts.getByRole("link", { name: "Highest total", exact: true }).click();
    await expect(page).toHaveURL(/sort=total_desc/);
    await expect(sortPanel.getByText(/Sort: Highest total/)).toBeVisible();
    await sortPanel.getByText(/Sort: Highest total/).click();
    await expect(sorts.getByRole("link", { name: "Highest total", exact: true })).toHaveAttribute("aria-current", "true");
    await sortPanel.getByText("Hide sort options").click();
    await expect(sorts).toBeHidden();
  });
});

test.describe("compare", () => {
  test("TC-C01 / TC-C02 / TC-C03: compare two, then three; a fourth is blocked", async ({ page }) => {
    await page.goto(SEARCH);
    await card(page, "CAR-001").getByRole("checkbox", { name: /Compare/ }).click();
    await card(page, "CAR-002").getByRole("checkbox", { name: /Compare/ }).click();
    await page.getByRole("link", { name: /^Compare/ }).first().click();
    await expect(page.getByTestId("compare-column")).toHaveCount(2);
    await expect(page.getByTestId("compare-total")).toHaveText(["$240.00", "$270.00"]);

    await page.goto(SEARCH);
    // Wait until the page has loaded the saved comparison; a click before that is reset.
    await expect(card(page, "CAR-001").getByRole("checkbox", { name: /Compare/ })).toBeChecked();
    await card(page, "CAR-003").getByRole("checkbox", { name: /Compare/ }).click();
    await expect(card(page, "CAR-003").getByRole("checkbox", { name: /Compare/ })).toBeChecked();
    await card(page, "CAR-004").getByRole("checkbox", { name: /Compare/ }).click();
    await expect(card(page, "CAR-004").getByText("You can compare up to 3 vehicles")).toBeVisible();
    await page.getByRole("link", { name: /^Compare/ }).first().click();
    await expect(page.getByTestId("compare-column")).toHaveCount(3);
  });

  test("ticking Compare on a vehicle page lists the picks with a way to the comparison; C opens it anywhere", async ({ page }) => {
    await page.goto(`/vehicles/${fx.vehicles["CAR-001"]}?pickup=2026-12-10T10:00&return=2026-12-13T10:00&location=SJC`);
    await expect(page.getByTestId("compare-summary")).toHaveCount(0);
    await page.getByRole("checkbox", { name: /Compare/ }).check();
    const summary = page.getByTestId("compare-summary");
    await expect(summary).toContainText("In your comparison · 1 of 3");
    await expect(summary).toContainText("Pick at least one more car.");
    await expect(summary.getByRole("link", { name: "Compare 1 vehicle" })).toHaveAttribute("aria-keyshortcuts", "C");

    // Add a second car from the results, then come back: both are listed.
    await summary.getByRole("link", { name: /from the results/ }).click();
    await expect(page).toHaveURL(/\/search\?/);
    await card(page, "CAR-002").getByRole("checkbox", { name: /Compare/ }).click();
    await page.goto(`/vehicles/${fx.vehicles["CAR-001"]}?pickup=2026-12-10T10:00&return=2026-12-13T10:00&location=SJC`);
    await expect(summary).toContainText("2 of 3");
    await expect(summary).not.toContainText("Pick at least one more");

    // The shortcut is ignored while typing, and works otherwise.
    await page.getByLabel("Pickup date and time").press("c");
    await expect(page).toHaveURL(/\/vehicles\//);
    await page.getByRole("checkbox", { name: /Compare/ }).focus();
    await page.keyboard.press("c");
    await expect(page).toHaveURL(/\/compare\?ids=/);
    await expect(page.getByTestId("compare-column")).toHaveCount(2);

    // Removing from the summary unticks it.
    await page.goto(`/vehicles/${fx.vehicles["CAR-001"]}?pickup=2026-12-10T10:00&return=2026-12-13T10:00&location=SJC`);
    await summary.getByRole("button", { name: /Remove .* from compare/ }).first().click();
    await expect(page.getByRole("checkbox", { name: /Compare/ })).not.toBeChecked();
    await expect(summary).toHaveCount(0);
  });

  test("TC-C04: a compared vehicle that became unavailable cannot be booked", async ({ page }) => {
    const ids = `${fx.vehicles["CAR-001"]},${fx.vehicles["CAR-002"]}`;
    const url = `/compare?ids=${ids}&pickup=2026-12-10T10:00&return=2026-12-13T10:00&location=SJC`;
    await page.goto(url);
    await expect(page.getByRole("button", { name: /^Reserve/ })).toHaveCount(2);
    // Another customer books CAR-001 while this page is open.
    const q = await createQuote(admin, { vehicleId: fx.vehicles["CAR-001"], pickupAt: MATEO.pickup, returnAt: MATEO.ret, userId: fx.ids.customer2 });
    if (!q.ok) throw new Error("quote");
    await submitCheckout(admin, { userId: fx.ids.customer2, quoteId: q.quoteId, idempotencyKey: randomUUID(), contactName: "Cam", contactPhone: "408-555-0102", cardNumber: "4242424242424242" });
    // Continuing with the stale column is refused and explained.
    await page.getByRole("button", { name: /Reserve\s?: 2024 Toyota Camry/ }).click();
    await expect(page.getByText("That vehicle is no longer available for these dates")).toBeVisible();
    await expect(page.getByText("No longer available for these dates", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Reserve/ })).toHaveCount(1);
    expect(await bookingCount()).toBe(1);
  });
});

test.describe("booking", () => {
  test("TC-PR01 / TC-PR03 / TC-CK01 / TC-B01 / TC-B02 / TC-BC01-03: reserve CAR-001 for $240 end to end", async ({ page }) => {
    await page.goto(SEARCH);
    await card(page, "CAR-001").getByRole("link", { name: /^Reserve/ }).click();
    await expect(page.getByTestId("price-total")).toHaveText("$240.00");
    await page.getByRole("button", { name: "Reserve this vehicle" }).click();

    // Preconfirmation: correct details, and no booking side effect.
    await expect(page.getByRole("heading", { name: "Review your reservation" })).toBeVisible();
    await expect(page.getByTestId("trip-vehicle")).toHaveText("2024 Toyota Camry");
    await expect(page.getByTestId("price-total")).toHaveText("$240.00");
    await expect(page.getByText("Free cancellation up to 24 hours before pickup.")).toBeVisible();
    await page.reload();
    expect(await bookingCount()).toBe(0);
    expect((await admin.from("occupancy").select("id")).data).toHaveLength(0);

    // Checkout opens without an account (guests only give an email). A
    // signed-in customer books under their account; signing in returns here.
    await page.getByRole("link", { name: "Continue to checkout" }).click();
    await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await page.goto(`/login?next=${encodeURIComponent(new URL(page.url()).pathname)}`);
    await login(page, "test.customer");
    await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
    await expect(page.getByTestId("trip-vehicle")).toHaveText("2024 Toyota Camry");

    await fillCheckout(page, "4242 4242 4242 4242");
    await page.getByRole("button", { name: /Pay \$240\.00 and reserve/ }).click();
    await expect(page.getByRole("heading", { name: "Your reservation is confirmed" })).toBeVisible();
    const reference = await page.getByTestId("booking-reference").textContent();
    expect(reference).toMatch(/^CR-\d+$/);
    await expect(page.getByTestId("price-total")).toHaveText("$240.00");
    await expect(page.getByTestId("payment-line")).toContainText("Simulated payment of $240.00");
    const confirmationUrl = page.url();

    // Refresh and back/resubmit never create a second booking.
    await page.reload();
    await expect(page.getByTestId("booking-reference")).toHaveText(reference!);
    await page.goBack();
    await page.goto(confirmationUrl.replace(/\/bookings\/.*/, "") + "/trips");
    await expect(page.locator(`[data-testid="trip-row"][data-reference="${reference}"]`)).toBeVisible();
    expect(await bookingCount()).toBe(1);

    // The vehicle is gone from search for those dates.
    await page.goto(SEARCH);
    await expect(page.getByTestId("result-count")).toHaveText("3 vehicles found");
    await expect(card(page, "CAR-001")).toHaveCount(0);

    // The partner dashboard shows the same reservation.
    await signOut(page);
    await page.goto("/login?next=/partner");
    await login(page, "test.partner");
    await expect(page.locator(`[data-testid="reservation-row"][data-reference="${reference}"]`)).toContainText("$240.00");

    // TC-BC04: a different customer cannot open the confirmation.
    await signOut(page);
    await page.goto(`/login?next=${encodeURIComponent(new URL(confirmationUrl).pathname)}`);
    await login(page, "test.customer2");
    await expect(page.getByText(/could not be found|404/i).first()).toBeVisible();
    await expect(page.getByText(reference!)).toHaveCount(0);
  });

  test("guest checkout: no account; after booking, license and insurance complete the reservation; the trip shows under Trips", async ({ page }) => {
    await page.goto(`/vehicles/${fx.vehicles["CAR-003"]}?pickup=2026-12-10T10:00&return=2026-12-13T10:00&location=SJC`);
    await page.getByRole("button", { name: "Reserve this vehicle" }).click();
    await page.getByRole("link", { name: "Continue to checkout" }).click();
    await expect(page).toHaveURL(/\/checkout\//);
    await expect(page.getByTestId("checkout-documents")).toContainText("After you book, upload your driver's license and proof of insurance");
    // Sample driver details are filled in; the email is unique to this checkout.
    await expect(page.getByTestId("contact-sample")).toBeVisible();
    await expect(page.getByLabel("Full name")).toHaveValue("John Doe");
    await expect(page.getByLabel("Mobile phone")).toHaveValue("408-555-0123");
    await expect(page.getByLabel("Email")).toHaveValue(/^john\.doe\.[0-9a-f]{8}@example\.com$/);
    await page.getByLabel("Email").fill("");
    await page.getByRole("button", { name: /Pay \$210\.00 and reserve/ }).click();
    await expect(page.getByText("Enter the email for your confirmation")).toBeVisible();
    expect(await bookingCount()).toBe(0);
    await page.getByLabel("Email").fill("guest.checkout@carrus.test");
    await fillCheckout(page, "4242 4242 4242 4242");
    await page.getByRole("button", { name: /Pay \$210\.00 and reserve/ }).click();
    await expect(page.getByRole("heading", { name: "Your reservation is confirmed" })).toBeVisible();
    await page.reload();
    const reference = await page.getByTestId("booking-reference").textContent();
    expect(reference).toMatch(/^CR-\d+$/);
    expect(await bookingCount()).toBe(1);

    // Booked, but not complete until the documents are on file.
    await expect(page.getByTestId("reservation-incomplete")).toContainText("Finish your reservation: upload your driver's license and proof of insurance");
    await page.getByLabel("Driver's license file").setInputFiles({ name: "license.jpg", mimeType: "image/jpeg", buffer: JPEG });
    await expect(page.getByText("Driver's license uploaded.")).toBeVisible();
    await expect(page.getByTestId("reservation-incomplete")).toContainText("upload your proof of insurance");
    await page.getByLabel("Proof of insurance file").setInputFiles({ name: "insurance.pdf", mimeType: "application/pdf", buffer: PDF });
    await expect(page.getByText("Proof of insurance uploaded.")).toBeVisible();
    await expect(page.getByTestId("reservation-complete")).toBeVisible();
    // A guest's documents belong to this booking.
    const { data: docs } = await admin.from("renter_documents").select("kind").not("booking_id", "is", null);
    expect((docs ?? []).map((d) => d.kind).sort()).toEqual(["drivers_license", "insurance"]);
    await expect(page.getByTestId("ready-progress")).toHaveText("2 of 4 done");

    // Guests see their trips without signing in.
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Trips" }).click();
    await expect(page.getByTestId("guest-trips-note")).toBeVisible();
    await page.locator(`[data-testid="trip-row"][data-reference="${reference}"]`).getByRole("link").first().click();
    await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]{36}\/confirmation$/);
  });

  test("TC-CK02 / TC-CK03 / TC-PT04: missing field is blocked; declined payment makes no booking and frees the car", async ({ page }) => {
    await page.goto("/login?next=/");
    await login(page, "test.customer");
    await page.goto(`/vehicles/${fx.vehicles["CAR-002"]}?pickup=2026-12-10T10:00&return=2026-12-13T10:00&location=SJC`);
    await page.getByRole("button", { name: "Reserve this vehicle" }).click();
    await page.getByRole("link", { name: "Continue to checkout" }).click();

    await fillCheckout(page, "4242 4242 4242 4242");
    await page.getByLabel("Security code").fill("");
    await page.getByRole("button", { name: /Pay \$270\.00/ }).click();
    await expect(page.getByText("Enter the security code")).toBeVisible();
    expect(await bookingCount()).toBe(0);

    await fillCheckout(page, "4000 0000 0000 0002");
    await page.getByRole("button", { name: /Pay \$270\.00/ }).click();
    await expect(page.getByTestId("checkout-message")).toContainText("Your card was declined.");
    expect(await bookingCount()).toBe(0);
    expect((await admin.from("payments").select("state")).data).toEqual([{ state: "failed" }]);

    // Retry with the approving card succeeds: availability was released.
    await fillCheckout(page, "4242 4242 4242 4242");
    await page.getByRole("button", { name: /Pay \$270\.00/ }).click();
    await expect(page.getByRole("heading", { name: "Your reservation is confirmed" })).toBeVisible();
    expect(await bookingCount()).toBe(1);
  });

  test("TC-PR02: stale availability blocks at preconfirmation", async ({ page }) => {
    await page.goto(`/vehicles/${fx.vehicles["CAR-003"]}?pickup=2026-12-10T10:00&return=2026-12-13T10:00&location=SJC`);
    await page.getByRole("button", { name: "Reserve this vehicle" }).click();
    await expect(page.getByRole("link", { name: "Continue to checkout" })).toBeVisible();
    const q = await createQuote(admin, { vehicleId: fx.vehicles["CAR-003"], pickupAt: MATEO.pickup, returnAt: MATEO.ret, userId: fx.ids.customer2 });
    if (!q.ok) throw new Error("quote");
    await submitCheckout(admin, { userId: fx.ids.customer2, quoteId: q.quoteId, idempotencyKey: randomUUID(), contactName: "Cam", contactPhone: "408-555-0102", cardNumber: "4242424242424242" });
    await page.reload();
    await expect(page.getByTestId("quote-blocked")).toContainText("no longer available");
    await expect(page.getByRole("link", { name: "Continue to checkout" })).toHaveCount(0);
  });
});

test.describe("accounts, partners and admin", () => {
  test("register, stay signed in across reloads, sign out, sign back in", async ({ page }) => {
    const email = `e2e.${Date.now()}@carrus.test`;
    await page.goto("/signup");
    // First and last name are separate, and both are required.
    await page.getByLabel("First name").fill("Riley");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("Sup3r#Secret");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Enter your last name")).toBeVisible();
    await expect(page.getByLabel("First name")).toHaveValue("Riley");
    await page.getByLabel("Last name").fill("Renter");
    await page.getByLabel("Password").fill("Sup3r#Secret");
    // The eye button shows what was typed, and hides it again; the value is kept.
    const password = page.getByLabel("Password");
    const toggle = page.getByRole("button", { name: "Show characters" });
    await expect(password).toHaveAttribute("type", "password");
    await toggle.click();
    await expect(password).toHaveAttribute("type", "text");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(password).toHaveValue("Sup3r#Secret");
    await toggle.click();
    await expect(password).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByTestId("account-email")).toHaveText(email);
    await expect(page.getByText("Riley Renter", { exact: true }).first()).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("account-email")).toHaveText(email);
    await signOut(page);
    // Signed out, Trips shows guest trips (none here) and offers to sign in.
    await page.goto("/trips");
    await expect(page.getByTestId("trips-empty")).toBeVisible();
    await page.getByTestId("trips-empty").getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Ftrips/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByTestId("form-message")).toContainText("do not match");
    await page.getByLabel("Password").fill("Sup3r#Secret");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "My trips" })).toBeVisible();
    // A customer cannot open partner or admin pages.
    await page.goto("/admin");
    await expect(page.getByText("does not have access")).toBeVisible();
    await page.goto("/partner");
    await expect(page).toHaveURL(/join-the-fleet/);
  });

  test("password reset: emailed link lets the user choose a new password", async ({ page }) => {
    const email = "test.customer2@carrus.test";
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByTestId("form-message")).toContainText("reset link is on its way");
    // Local Supabase delivers mail to Mailpit; read the newest message for this address.
    let link = "";
    await expect(async () => {
      const list = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`)).json();
      const id = list.messages[0].ID;
      const message = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${id}`)).json();
      link = /https?:\/\/[^\s"<>)]+\/auth\/v1\/verify[^\s"<>)]+/.exec(message.Text ?? message.HTML)![0].replace(/&amp;/g, "&");
      expect(new Date(message.Date).getTime()).toBeGreaterThan(Date.now() - 30_000);
    }).toPass({ timeout: 15_000 });
    await page.goto(link);
    await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
    // Each password box has its own show button.
    await expect(page.getByRole("button", { name: "Show characters" })).toHaveCount(2);
    await page.getByLabel("New password", { exact: true }).fill("short");
    await page.getByLabel("Repeat new password").fill("short");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("Use at least 8 characters")).toBeVisible();
    await page.getByLabel("New password", { exact: true }).fill("N3w#Password");
    await page.getByLabel("Repeat new password").fill("N3w#Password");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("Your password was changed.")).toBeVisible();
    await signOut(page);
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("N3w#Password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByTestId("account-email")).toHaveText(email);
  });

  test("TC-P02 / TC-P03 / TC-P04: partner rate edit persists; missing and negative rates are rejected", async ({ page }) => {
    await page.goto("/login?next=/partner");
    await login(page, "test.partner");
    const row = page.locator('[data-testid="fleet-row"][data-code="CAR-001"]');
    await expect(row.getByTestId("fleet-rate")).toHaveText("$60.00");
    await row.getByRole("link", { name: /Edit/ }).click();
    const rate = page.getByLabel("Daily rate ($)");
    await rate.fill("");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Enter a daily rate")).toBeVisible();
    await rate.fill("-5");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Daily rate must be a positive dollar amount")).toBeVisible();
    await rate.fill("65");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByTestId("partner-notice")).toHaveText("Changes saved.");
    await page.reload();
    await expect(row.getByTestId("fleet-rate")).toHaveText("$65.00");
    // Three days at $65 plus $60 of fees.
    await page.goto(SEARCH);
    await expect(card(page, "CAR-001").getByTestId("card-total")).toHaveText("$255.00");
  });

  test("TC-P01: apply to the fleet, admin verifies, listing is reviewed, then appears in search", async ({ page }) => {
    const email = `host.${Date.now()}@carrus.test`;
    await page.goto("/signup?next=/join-the-fleet");
    await page.getByLabel("First name").fill("Harper");
    await page.getByLabel("Last name").fill("Host");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("Sup3r#Secret");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByLabel("I am applying as").selectOption("individual");
    await page.getByLabel("Name customers will see").fill("Harper's Hatchbacks");
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(page.getByTestId("application-status")).toContainText("waiting for an administrator");
    await page.goto("/partner/vehicles/new");
    await expect(page).toHaveURL(/join-the-fleet/); // pending partners cannot list

    await signOut(page);
    await page.goto("/login?next=/admin");
    await login(page, "test.admin");
    await page.locator('[data-testid="pending-partner"]', { hasText: "Harper's Hatchbacks" }).getByRole("button", { name: /Approve/ }).click();
    await expect(page.getByText("Partner application updated.")).toBeVisible();

    await signOut(page);
    await page.goto("/login?next=/partner/vehicles/new");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("Sup3r#Secret");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByLabel("Make").fill("Mazda");
    await page.getByLabel("Model").fill("3");
    await page.getByLabel("Year").fill("2023");
    await page.getByLabel("Color").fill("Red");
    await page.getByLabel("Vehicle type").selectOption("Sedan");
    await page.getByLabel("Seats").fill("5");
    await page.getByLabel("Pickup location").selectOption("sjc");
    await page.getByLabel("Daily rate ($)").fill("55");
    await page.getByLabel("Available from").fill("2026-12-01T00:00");
    await page.getByLabel("Available until").fill("2026-12-31T00:00");
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(page.getByTestId("partner-notice")).toContainText("submitted for administrator review");
    await expect(page.locator('[data-testid="fleet-row"]')).toContainText("Pending review");

    // Not public before approval.
    await page.goto(SEARCH);
    await expect(page.getByTestId("result-count")).toHaveText("4 vehicles found");

    await signOut(page);
    await page.goto("/login?next=/admin");
    await login(page, "test.admin");
    await page.locator('[data-testid="pending-listing"]', { hasText: "Mazda" }).getByRole("button", { name: /Approve/ }).click();
    await expect(page.getByText("Listing review recorded.")).toBeVisible();
    await page.goto(SEARCH);
    await expect(page.getByTestId("result-count")).toHaveText("5 vehicles found");
    await expect(page.getByRole("heading", { name: "Mazda 3" })).toBeVisible();
    await expect(page.getByTestId("listed-by").filter({ hasText: "Harper's Hatchbacks" })).toContainText("Listed by Harper's Hatchbacks");
    await expect(page.getByTestId("listed-by").filter({ hasText: "Harper's Hatchbacks" })).toContainText("verified");
  });
});
