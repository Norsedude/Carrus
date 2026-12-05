import { expect, test } from "@playwright/test";

const search = "/search?location=SJC&pickup=2026-12-10T10:00&return=2026-12-13T10:00&type=SUV";

test("mobile date picker pages months, keeps filters and accepts exact times", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(search);
  const pickup = page.getByRole("button", { name: "Pickup", exact: true });
  const ret = page.getByRole("button", { name: "Return", exact: true });
  await pickup.click();
  const picker = page.getByRole("dialog", { name: "Pickup date and time" });
  await expect(picker).toBeVisible();
  await picker.getByRole("button", { name: "Next month" }).click();
  await expect(picker.getByText("January 2027")).toBeVisible();
  await picker.getByRole("button", { name: "Tuesday, January 5, 2027" }).click();
  await picker.getByLabel("Pickup time", { exact: true }).selectOption("custom");
  await picker.getByLabel("Exact time").fill("13:17");
  await picker.getByRole("button", { name: "Choose return" }).click();
  const returnPicker = page.getByRole("dialog", { name: "Return date and time" });
  await expect(returnPicker).toBeVisible();
  await expect(returnPicker.getByText("1:17 PM", { exact: true })).toBeVisible();
  const searchForm = page.locator("form").filter({ has: returnPicker });
  await expect(searchForm.locator('input[name="pickup"]')).toHaveValue("2026-12-10T10:00");
  await returnPicker.getByRole("button", { name: "Thursday, January 7, 2027" }).click();
  await returnPicker.getByLabel("Return time", { exact: true }).selectOption("11:30");
  await returnPicker.getByRole("button", { name: "Apply" }).click();
  await expect(pickup).toBeFocused();
  await expect(pickup).toContainText("Jan 5");
  await expect(pickup).toContainText("1:17 PM");
  await expect(ret).toContainText("Jan 7");

  await ret.click();
  await expect(returnPicker.getByText("1:17 PM", { exact: true })).toBeVisible();
  await expect(returnPicker.getByRole("button", { name: "Monday, January 4, 2027" })).toBeDisabled();
  await returnPicker.getByRole("button", { name: "Tuesday, January 5, 2027" }).click();
  await expect(returnPicker.getByText("Return must be after pickup.")).toBeVisible();
  await expect(returnPicker.getByRole("button", { name: "Apply" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(returnPicker).toBeHidden();
  await expect(ret).toBeFocused();
  await expect(ret).toContainText("Jan 7");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
    pickup: "2027-01-05T13:17",
    return: "2027-01-07T11:30",
    type: "SUV",
  });
});

test("pickup and return drafts can be revised and cancelled together", async ({ page }) => {
  await page.goto(search);
  const pickup = page.getByRole("button", { name: "Pickup", exact: true });
  const ret = page.getByRole("button", { name: "Return", exact: true });
  await pickup.click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("button", { name: "Friday, December 11, 2026" }).click();
  await picker.getByRole("button", { name: "Choose return" }).click();
  await picker.getByRole("button", { name: "Monday, December 14, 2026" }).click();
  await picker.getByRole("button", { name: "Edit pickup" }).click();
  await expect(picker.getByRole("button", { name: "Friday, December 11, 2026" })).toHaveAttribute("aria-pressed", "true");
  await picker.getByRole("button", { name: "Choose return" }).click();
  await expect(picker.getByRole("button", { name: "Monday, December 14, 2026" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
  await expect(pickup).toContainText("Dec 10");
  await expect(ret).toContainText("Dec 13");
});

test("return picker shows pickup time and redraws the trip across months", async ({ page }) => {
  await page.goto("/search?location=SJC&pickup=2026-12-30T09:15&return=2027-01-02T10:00");
  const ret = page.getByRole("button", { name: "Return", exact: true });
  await ret.click();
  const picker = page.getByRole("dialog", { name: "Return date and time" });
  await expect(picker.getByText("Wed, Dec 30", { exact: true })).toBeVisible();
  await expect(picker.getByRole("definition").filter({ hasText: "9:15 AM" })).toBeVisible();
  const date = (label: string) => picker.getByRole("button", { name: label, exact: true });
  await expect(date("Friday, January 1, 2027")).toHaveAccessibleDescription("During your trip");
  await expect(date("Saturday, January 2, 2027")).toHaveAccessibleDescription("Return");

  await date("Tuesday, January 5, 2027").click();
  await expect(date("Saturday, January 2, 2027")).toHaveAccessibleDescription("During your trip");
  await expect(date("Tuesday, January 5, 2027")).toHaveAccessibleDescription("Return");
  await picker.getByLabel("Return time", { exact: true }).selectOption("14:45");
  await expect(picker.getByRole("definition").filter({ hasText: "2:45 PM" })).toBeVisible();

  await picker.getByRole("button", { name: "Previous month" }).click();
  await expect(date("Wednesday, December 30, 2026")).toHaveAccessibleDescription("Pickup");
  await expect(date("Thursday, December 31, 2026")).toHaveAccessibleDescription("During your trip");
  await date("Thursday, December 31, 2026").click();
  await picker.getByRole("button", { name: "Next month" }).click();
  await expect(date("Friday, January 1, 2027")).not.toHaveAttribute("aria-describedby");
  await picker.getByRole("button", { name: "Apply" }).click();
  await expect(ret).toContainText("Dec 31");
  await expect(ret).toContainText("2:45 PM");
});

test("search still submits native date and time fields with JavaScript disabled", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("http://localhost:3000/");
    await page.getByLabel("Where", { exact: true }).fill("SJC");
    await page.getByLabel("Pickup", { exact: true }).fill("2026-12-10T10:00");
    await page.getByLabel("Return", { exact: true }).fill("2026-12-13T15:30");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("return")).toBe("2026-12-13T15:30");
  } finally {
    await context.close();
  }
});
