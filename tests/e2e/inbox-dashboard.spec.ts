import { expect, test, type Page } from "@playwright/test";
import { seedSanjay } from "../../scripts/seed";
import { admin } from "../integration/helpers";

async function login(page: Page, name: string, next = "/inbox") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email", { exact: true }).fill(`${name}@carrus.test`);
  await page.getByLabel("Password", { exact: true }).fill("Test#1234");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(`http://localhost:3000${next}`);
}

test("dashboard overview leads into booking-specific steps, details and editable opening replies", async ({ page }) => {
  const fx = await seedSanjay();
  await admin.from("notifications").insert([
    { user_id: fx.ids.customer1, booking_id: fx.reservations["#1001"], kind: "booking.test", title: "Reminder for #1001", body: "Finish this booking's steps", link: `/inbox/${fx.reservations["#1001"]}` },
    { user_id: fx.ids.customer1, booking_id: fx.reservations["#1002"], kind: "booking.test", title: "Reminder for #1002", body: "A different booking", link: `/inbox/${fx.reservations["#1002"]}` },
  ]);
  await login(page, "test.customer");
  await expect(page.getByTestId("inbox-dashboard")).toBeInViewport();
  await expect(page.getByTestId("dashboard-action").first()).toBeVisible();
  await page.getByTestId("conversation").filter({ hasText: "#1001" }).click();
  await expect(page.locator('[data-testid="conversation"][aria-current="page"]')).toBeInViewport();
  const taskPanel = page.getByTestId("booking-tasks");
  await expect(taskPanel).toContainText("Only #1001");
  await expect(taskPanel).not.toContainText("#1002");
  await expect(taskPanel.getByTestId("booking-task").filter({ hasText: "Upload your driver's license" })).toHaveAttribute("data-status", "action");
  await expect(taskPanel).toContainText("DO NEXT");
  await expect(page.getByTestId("booking-summary")).toContainText("#1001");
  await expect(page.getByTestId("booking-summary")).toContainText("Confirmed");
  await expect(page.getByTestId("booking-summary")).toContainText("Pickup");
  await expect(page.getByTestId("booking-summary")).toContainText("Return");
  await expect(page.getByTestId("opening-message")).toHaveCount(2);
  await expect(page.getByTestId("opening-message").filter({ hasText: "Renter" })).toContainText("pickup details");
  await page.getByRole("button", { name: "Use this reply", exact: true }).click();
  const draft = await page.getByLabel("Message", { exact: true }).inputValue();
  expect(draft).toContain("#1001");
  expect((await admin.from("booking_messages").select("id").eq("booking_id", fx.reservations["#1001"])).data).toEqual([]);
  const updates = page.getByTestId("inbox-updates-panel");
  await expect(updates).toContainText("Reminder for #1001");
  await expect(updates).not.toContainText("Reminder for #1002");
  await updates.getByRole("button", { name: "Mark all as read", exact: true }).click();
  expect((await admin.from("notifications").select("read_at").eq("booking_id", fx.reservations["#1002"]).eq("kind", "booking.test").single()).data?.read_at).toBeNull();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByTestId("chat-message")).toContainText(draft);
  await expect(page.locator('[data-testid="opening-message"][data-role="customer"]')).toHaveCount(0);
});

test("host steps and completed-booking greetings reflect the booking state", async ({ page }) => {
  const fx = await seedSanjay();
  await login(page, "test.partner", `/inbox/${fx.reservations["#1001"]}`);
  await expect(page.getByTestId("booking-tasks")).toContainText("Prepare the vehicle");
  await expect(page.getByTestId("booking-tasks")).not.toContainText("Upload your driver's license");
  await expect(page.locator('[data-testid="opening-message"][data-role="partner"]')).toContainText("preparation");
  await page.getByRole("button", { name: "Use this reply", exact: true }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/Thanks for booking/);
  await page.getByTestId("conversation").filter({ hasText: "#1008" }).click();
  await expect(page.getByTestId("booking-tasks")).toContainText("All set");
  await expect(page.getByTestId("booking-task")).toHaveCount(0);
  await expect(page.locator('[data-testid="opening-message"][data-role="partner"]')).toContainText("enjoyed your trip");
  await page.getByTestId("conversation").filter({ hasText: "#1010" }).click();
  await expect(page.getByTestId("booking-tasks")).toContainText("Dispute under review");
});

test("pane dividers resize by dragging and keyboard, persist, reset and fit smaller screens", async ({ page }) => {
  const fx = await seedSanjay();
  await page.setViewportSize({ width: 1600, height: 1000 });
  await login(page, "test.customer", `/inbox/${fx.reservations["#1001"]}`);
  const left = page.getByRole("separator", { name: "Resize conversations", exact: true });
  const start = Number(await left.getAttribute("aria-valuenow"));
  const box = (await left.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await page.mouse.move(box.x + 70, box.y + box.height / 2, { steps: 8 }); await page.mouse.up();
  await expect.poll(async () => Number(await left.getAttribute("aria-valuenow"))).toBeGreaterThan(start + 40);
  const saved = await left.getAttribute("aria-valuenow");
  const horizontal = page.getByRole("separator", { name: "Resize tasks and updates", exact: true });
  await horizontal.focus(); await horizontal.press("ArrowDown");
  await expect(horizontal).toHaveAttribute("aria-valuenow", "55");
  await page.reload();
  await expect(left).toHaveAttribute("aria-valuenow", saved!);
  await expect(horizontal).toHaveAttribute("aria-valuenow", "55");
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.getByRole("button", { name: "Reset inbox layout", exact: true }).click();
  await expect(left).toHaveAttribute("aria-valuenow", "256");
  await expect(horizontal).toHaveAttribute("aria-valuenow", "50");
  expect(await page.getByLabel("Message", { exact: true }).evaluate((el) => getComputedStyle(el).resize)).toBe("vertical");
});
