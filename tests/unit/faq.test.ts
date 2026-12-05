import { describe, expect, it } from "vitest";
import { FAQS } from "@/lib/faq";
import { FREE_CANCEL_HOURS } from "@/server/booking/cancellation";
import { CLEANING_FEE_CENTS, FUEL_FEE_PER_QUARTER_CENTS } from "@/server/inspections/fees";

describe("home page FAQ", () => {
  it("has a question and an answer for every entry, with no duplicates", () => {
    expect(FAQS).toHaveLength(9);
    for (const f of FAQS) {
      expect(f.question.trim().endsWith("?")).toBe(true);
      expect(f.answer.trim().length).toBeGreaterThan(40);
    }
    expect(new Set(FAQS.map((f) => f.question)).size).toBe(FAQS.length);
  });

  it("describes Carrus, not another company", () => {
    expect(JSON.stringify(FAQS)).not.toMatch(/turo/i);
  });

  it("matches the fees the app actually charges", () => {
    const text = FAQS.map((f) => f.answer).join(" ");
    expect(text).toContain(`$${CLEANING_FEE_CENTS / 100}`);
    expect(text).toContain(`$${FUEL_FEE_PER_QUARTER_CENTS / 100}`);
    expect(text).toContain(`${FREE_CANCEL_HOURS} hours`);
  });
});
