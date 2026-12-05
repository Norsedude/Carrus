import { describe, expect, it } from "vitest";
import { FAQS } from "@/lib/faq";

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
    expect(text).toContain("$50");
    expect(text).toContain("$20");
    expect(text).toContain("24 hours");
  });
});
