import { describe, expect, it } from "vitest";
import { validateSupportMessage } from "@/server/support/validate";

const good = { name: "Casey Lee", email: "Casey@Example.com ", topic: "booking", message: "My pickup time looks wrong on the trip page." };

describe("support message validation", () => {
  it("accepts a complete message and normalizes it", () => {
    const r = validateSupportMessage({ ...good, name: "  Casey Lee " });
    expect(r).toEqual({ ok: true, data: { name: "Casey Lee", email: "casey@example.com", topic: "booking", message: good.message } });
  });

  it("reports each missing or bad field", () => {
    const r = validateSupportMessage({ name: " ", email: "nope", topic: "", message: "short" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fieldErrors).sort()).toEqual(["email", "message", "name", "topic"]);
  });

  it("rejects an unknown topic", () => {
    const r = validateSupportMessage({ ...good, topic: "refund-everything" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.topic).toBeTruthy();
  });

  it("limits message length", () => {
    expect(validateSupportMessage({ ...good, message: "x".repeat(2001) }).ok).toBe(false);
    expect(validateSupportMessage({ ...good, message: "x".repeat(2000) }).ok).toBe(true);
  });

  it("treats missing fields as empty", () => {
    expect(validateSupportMessage({}).ok).toBe(false);
  });
});
