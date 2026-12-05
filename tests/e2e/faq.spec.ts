import { expect, test } from "@playwright/test";
import { FAQS } from "../../src/lib/faq";

test("homepage FAQ answers open with mouse and keyboard and leave search available", async ({ page }) => {
  await page.goto("/#faq");
  const faq = page.getByTestId("homepage-faq");
  await faq.scrollIntoViewIfNeeded();
  await expect(faq.getByRole("heading", { name: "Frequently asked questions" })).toBeVisible();
  await expect(faq.locator("details")).toHaveCount(9);
  const first = faq.locator("details").first();
  await first.locator("summary").click();
  await expect(first.locator("p")).toBeVisible();
  await expect(first).toContainText("as a guest");
  await first.locator("summary").press("Enter");
  await expect(first.locator("p")).toBeHidden();
  const cancellation = faq.locator("details").filter({ hasText: "What is the cancellation policy on Carrus?" });
  await cancellation.locator("summary").focus();
  await cancellation.locator("summary").press("Space");
  await expect(cancellation.locator("p")).toBeVisible();
  await expect(cancellation).toContainText("one day's rate");
  await expect(page.getByRole("heading", { name: "Search vehicles", exact: true })).toHaveCount(1);
});

test("homepage FAQ stays usable on mobile with long answers expanded", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#faq");
  const faq = page.getByTestId("homepage-faq");
  await faq.scrollIntoViewIfNeeded();
  for (const question of [FAQS[1].question, FAQS[2].question, FAQS[8].question]) {
    const detail = faq.locator("details").filter({ hasText: question });
    await detail.locator("summary").click();
    await expect(detail.locator("p")).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test("FAQ content and native expand controls work with JavaScript disabled", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: "http://localhost:3000" });
  const page = await context.newPage();
  await page.goto("/#faq");
  const faq = page.getByTestId("homepage-faq");
  await faq.scrollIntoViewIfNeeded();
  await expect(faq).toBeVisible();
  const first = faq.locator("details").first();
  await first.locator("summary").click();
  await expect(first.locator("p")).toBeVisible();
  await expect(first).toContainText("as a guest");
  await context.close();
});
