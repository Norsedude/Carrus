import { expect, test, type Page } from "@playwright/test";
import { seedMateo } from "../../scripts/seed";
import { admin } from "../integration/helpers";
import { JPEG, PDF } from "./docs";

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

test("guest: card on file, documents after booking complete it, guest inbox, partner reviews, pickup photos", async ({ page, browser }) => {
  // Checkout as a guest with the demo card on file: no card typing, no uploads.
  await page.goto(`/vehicles/${fx.vehicles["CAR-003"]}?pickup=2026-12-10T10:00&return=2026-12-13T10:00&location=SJC`);
  await page.getByRole("button", { name: "Reserve this vehicle" }).click();
  await page.getByRole("link", { name: "Continue to checkout" }).click();
  await expect(page.getByLabel("Demo Visa •••• 4242")).toBeChecked();
  await expect(page.getByLabel("Card number")).toHaveCount(0);
  await page.getByLabel("Email").fill("guest.prep@carrus.test");
  await page.getByLabel("Full name").fill("Gwen Guest");
  await page.getByLabel("Mobile phone").fill("408-555-0142");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Pay \$210\.00 and reserve/ }).click();

  // Lands on the trip page: car, host, pickup place and instructions, checklist.
  await expect(page.getByRole("heading", { name: "Your reservation is confirmed" })).toBeVisible();
  const id = /bookings\/([0-9a-f-]{36})/.exec(page.url())![1];
  await expect(page.getByTestId("car-and-host")).toContainText("2024 Toyota Corolla");
  await expect(page.getByTestId("host-card")).toContainText("Verified host");
  await expect(page.getByTestId("pickup-details")).toContainText("San José");
  await expect(page.getByTestId("pickup-instructions")).toContainText("Meet your host");
  await expect(page.getByRole("link", { name: "Google Maps" })).toHaveAttribute("href", /google\.com\/maps\/dir/);
  await expect(page.getByRole("button", { name: "Directions from my location" })).toBeVisible();
  await expect(page.getByTestId("trip-messages")).toContainText("Reservation confirmed");
  await expect(page.getByTestId("at-pickup")).toContainText("Show your host the driver's license");
  await expect(page.getByTestId("reservation-incomplete")).toBeVisible();
  await expect(page.getByTestId("ready-progress")).toHaveText("0 of 4 done");
  await expect(page.getByTestId("payment-line")).toContainText("Simulated payment of $210.00");
  await expect(page.getByTestId("trip-weather")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("weather-day").first()).toBeVisible();

  // Sign the agreement.
  await page.getByRole("button", { name: "Sign agreement" }).click();
  await expect(page.getByText("Tick the box to confirm you agree.")).toBeVisible();
  await page.getByLabel("I have read the rental agreement and agree to it.").check();
  await page.getByRole("button", { name: "Sign agreement" }).click();
  await expect(page.getByTestId("agreement-signed")).toContainText("Signed by Gwen Guest");

  // Upload documents to complete the reservation: a wrong file type is refused, then a photo and a PDF.
  await page.getByLabel("Driver's license file").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") });
  await expect(page.getByText("Use a JPG, PNG, WebP or PDF file.")).toBeVisible();
  await page.getByLabel("Driver's license file").setInputFiles({ name: "license.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(page.getByText("Driver's license uploaded.")).toBeVisible();
  await page.getByLabel("Proof of insurance file").setInputFiles({ name: "insurance.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(page.getByText("Proof of insurance uploaded.")).toBeVisible();
  await expect(page.getByTestId("reservation-complete")).toBeVisible();
  await expect(page.getByTestId("ready-progress")).toHaveText("3 of 4 done");
  await expect(page.locator('[data-task="pickup_photos"]')).toContainText("Opens when the host marks the car ready");

  // The guest has an inbox on this device: to-dos and messages.
  await page.getByRole("link", { name: /^Inbox/ }).first().click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.getByTestId("guest-inbox-note")).toBeVisible();
  const group = page.getByTestId("task-group");
  await expect(group.locator('[data-task="agreement"]')).toHaveAttribute("data-done", "true");
  await expect(group.locator('[data-task="insurance"]')).toHaveAttribute("data-done", "true");
  await expect(group.locator('[data-task="pickup_photos"]')).toHaveAttribute("data-done", "false");
  await expect(page.locator('[data-testid="notification"][data-kind="booking.prep"]')).toBeVisible();
  await expect(page.locator('[data-testid="notification"][data-kind="booking.confirmed"]')).toBeVisible();
  // Guests never see the host's messages for the same booking.
  await expect(page.locator('[data-testid="notification"][data-kind^="partner."]')).toHaveCount(0);
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);

  // The host sees the paperwork, gets inbox to-dos, and marks the car ready.
  const hostCtx = await browser.newContext();
  const host = await hostCtx.newPage();
  await login(host, "test.partner", "/inbox");
  await expect(host.getByTestId("host-task").filter({ hasText: "Prepare 2024 Toyota Corolla" })).toContainText("Renter paperwork: 3 of 3");
  await expect(host.locator('[data-testid="notification"][data-kind="partner.agreement"]')).toBeVisible();
  await host.goto(`/partner/reservations/${id}`);
  await expect(host.getByTestId("paperwork-agreement")).toContainText("Signed by Gwen Guest");
  await expect(host.getByTestId("paperwork-drivers_license")).toContainText("Uploaded");
  const href = await host.getByTestId("paperwork-insurance").getByRole("link", { name: "View" }).getAttribute("href");
  const file = await host.request.get(href!);
  expect(file.status()).toBe(200);
  expect((await file.body()).subarray(0, 5).toString()).toBe("%PDF-");
  await host.getByText("Prepare vehicle").click();
  await host.getByLabel("Vehicle is clean").check();
  await host.getByLabel("Fuel level is Full").check();
  await host.getByRole("button", { name: "Confirm ready" }).click();
  await expect(host.getByText(/Marked ready on/)).toBeVisible();
  await hostCtx.close();

  // Back as the guest: take the pickup photos without an account.
  await page.goto(`/bookings/${id}/confirmation`);
  await page.getByRole("link", { name: "Take pickup photos" }).click();
  await expect(page.getByRole("heading", { name: "Pickup condition check" })).toBeVisible();
  await page.getByLabel("Exterior damage").selectOption("None");
  await page.getByLabel("Fuel level").selectOption("Full");
  await page.getByLabel("Cleanliness").selectOption("Clean");
  for (const label of ["Exterior photo", "Fuel gauge photo", "Interior photo"]) {
    await page.getByLabel(label).setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: JPEG });
  }
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByText("Pickup photos saved. Enjoy your trip.")).toBeVisible();
  expect((await admin.from("bookings").select("state").eq("id", id).single()).data?.state).toBe("active");
});

test("signed-in customer: details filled in; documents uploaded once after booking complete this and later reservations", async ({ page }) => {
  await admin.from("vehicles").update({ pickup_instructions: "Garage level 2, stall 14. Text me when you arrive." }).eq("id", fx.vehicles["CAR-002"]);
  await login(page, "test.customer", `/vehicles/${fx.vehicles["CAR-002"]}?pickup=2026-12-10T10:00&return=2026-12-13T10:00&location=SJC`);
  await page.getByRole("button", { name: "Reserve this vehicle" }).click();
  await page.getByRole("link", { name: "Continue to checkout" }).click();
  await expect(page.getByTestId("contact-from-account")).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveValue("Casey Customer");
  await page.getByLabel("Mobile phone").fill("408-555-0101");
  await expect(page.getByTestId("checkout-documents")).toContainText("After you book, upload your driver's license and proof of insurance");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Pay \$270\.00/ }).click();
  await expect(page.getByRole("heading", { name: "Your reservation is confirmed" })).toBeVisible();
  await expect(page.getByTestId("reservation-incomplete")).toBeVisible();
  await expect(page.getByTestId("pickup-instructions")).toContainText("Instructions from your host");
  await expect(page.getByTestId("pickup-instructions")).toContainText("Garage level 2, stall 14.");

  await page.goto("/inbox");
  await expect(page.getByTestId("guest-inbox-note")).toHaveCount(0);
  await expect(page.getByTestId("profile-task")).toBeVisible();
  await expect(page.getByTestId("task-group")).toContainText("4 left");
  await page.getByRole("link", { name: "Finish these steps" }).click();
  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}#get-ready$/);
  await expect(page.getByTestId("get-ready")).toBeVisible();
  await expect(page.getByTestId("ready-progress")).toHaveText("0 of 4 done");

  // Uploaded from the trip page, the documents go on the profile and complete the reservation.
  await page.getByLabel("Driver's license file").setInputFiles({ name: "license.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(page.getByText("Driver's license saved to your profile.")).toBeVisible();
  await page.getByLabel("Proof of insurance file").setInputFiles({ name: "insurance.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(page.getByText("Proof of insurance saved to your profile.")).toBeVisible();
  await expect(page.getByTestId("reservation-complete")).toBeVisible();
  await expect(page.getByTestId("ready-progress")).toHaveText("2 of 4 done");

  // The next booking is complete right away: phone and documents are on file.
  await page.goto(`/vehicles/${fx.vehicles["CAR-003"]}?pickup=2026-12-10T10:00&return=2026-12-13T10:00&location=SJC`);
  await page.getByRole("button", { name: "Reserve this vehicle" }).click();
  await page.getByRole("link", { name: "Continue to checkout" }).click();
  await expect(page.getByLabel("Mobile phone")).toHaveValue("408-555-0101");
  await expect(page.locator('[data-testid="checkout-document"][data-state="on-file"]')).toHaveCount(2);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Pay \$210\.00/ }).click();
  await expect(page.getByRole("heading", { name: "Your reservation is confirmed" })).toBeVisible();
  await expect(page.getByTestId("reservation-complete")).toBeVisible();
});

test("guests always see the inbox; without a booking it explains how to get one", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("inbox-bell")).toBeVisible();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.getByTestId("inbox-empty")).toBeVisible();
});
