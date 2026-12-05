import { expect, test } from "@playwright/test";

const toggle = 'button[aria-label^="Theme:"]';

for (const colorScheme of ["light", "dark"] as const) {
  test(`header always switches the visible mode with a ${colorScheme} device preference`, async ({ page, context }) => {
    await page.emulateMedia({ colorScheme });
    await context.addCookies([{ name: "carrus_prefs", value: JSON.stringify({ theme: "system", accent: "sage" }), url: "http://localhost:3000" }]);
    await page.goto("/login");
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);

    let visible: "light" | "dark" = colorScheme;
    for (let i = 0; i < 6; i++) {
      await expect(page.locator(toggle)).toBeEnabled();
      await page.locator(toggle).click();
      visible = visible === "light" ? "dark" : "light";
      await expect(page.locator("html")).toHaveAttribute("data-theme", visible);
      await expect(page.locator(toggle)).toBeEnabled();
      await expect.poll(async () => {
        const cookie = (await context.cookies()).find(c => c.name === "carrus_prefs");
        return JSON.parse(decodeURIComponent(cookie!.value)).theme;
      }).toBe(visible);
    }
    await page.getByRole("link", { name: "Carrus home" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", visible);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", visible);
    await expect(page.locator("html")).toHaveAttribute("data-accent", "sage");
  });
}

test("slow and failed theme saves keep the control and page consistent", async ({ page, context }) => {
  await context.addCookies([{ name: "carrus_prefs", value: JSON.stringify({ theme: "light" }), url: "http://localhost:3000" }]);
  await page.goto("/login");
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/*", async route => {
    if (route.request().method() === "POST" && route.request().headers()["next-action"]) {
      await held;
    }
    await route.continue();
  });
  await page.locator(toggle).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(toggle)).toBeDisabled();
  release();
  await expect(page.locator(toggle)).toBeEnabled();
  await page.unroute("**/*");
  await page.route("**/*", route => route.request().method() === "POST" ? route.abort() : route.continue());
  await page.locator(toggle).click();
  await expect(page.getByRole("status")).toHaveText("Theme could not be saved. Please try again.");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(toggle)).toHaveAccessibleName("Theme: Dark. Switch to Light.");
  await expect(page.locator(toggle)).toBeEnabled();
});

test("saving System in account settings follows the device after the server render", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/login?next=%2Faccount");
  await page.getByLabel("Email", { exact: true }).fill("test.customer@carrus.test");
  await page.getByLabel("Password", { exact: true }).fill("Test#1234");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/account/);
  await page.getByRole("radio", { name: "System", exact: true }).check();
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect(page.getByText("Preferences saved on this device.")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme-pref", "system");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(toggle)).toHaveAccessibleName("Theme: Dark. Switch to Light.");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
