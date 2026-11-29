import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQuote, submitCheckout } from "@/server/booking/service";
import { seedMateo } from "../../scripts/seed";
import { MATEO, admin, anon, signIn } from "./helpers";

vi.mock("server-only", () => ({}));

let fx: Awaited<ReturnType<typeof seedMateo>>;
const contact = { contactName: "Casey Customer", contactPhone: "408-555-0101" };

beforeEach(async () => {
  fx = await seedMateo(false);
});

async function book(code = "CAR-001", pickup = MATEO.pickup, ret = MATEO.ret) {
  const q = await createQuote(admin, { vehicleId: fx.vehicles[code], pickupAt: pickup, returnAt: ret, userId: fx.ids.customer1 });
  if (!q.ok) throw new Error(q.code);
  const out = await submitCheckout(admin, { userId: fx.ids.customer1, quoteId: q.quoteId, idempotencyKey: randomUUID(), cardNumber: "4242424242424242", ...contact });
  if (out.status !== "confirmed") throw new Error(out.status);
  return out.bookingId;
}
const cancel = (id: string, actor: string, role: string, reason?: string) => admin.rpc("cancel_booking", { _booking: id, _actor: actor, _role: role, _reason: reason });
const row = async (id: string) => (await admin.from("bookings").select("state, refund_cents, cancellation_fee_cents, cancelled_by").eq("id", id).single()).data!;
const payments = async (id: string) => ((await admin.from("payments").select("state, amount_cents").eq("booking_id", id).order("created_at")).data ?? []).map((p) => `${p.state}:${p.amount_cents}`);
const available = async (code: string) => ((await anon().rpc("available_vehicle_ids", { _pickup: MATEO.pickup.toISOString(), _return: MATEO.ret.toISOString() })).data as string[]).includes(fx.vehicles[code]);

describe("cancellation and refunds (Milestone C)", () => {
  it("customer cancels more than 24h ahead: full refund, car released, partner notified", async () => {
    const id = await book();
    expect(await available("CAR-001")).toBe(false);
    expect((await cancel(id, fx.ids.customer1, "customer")).data).toEqual({ status: "cancelled", refund_cents: 24000, fee_cents: 0 });
    expect(await row(id)).toMatchObject({ state: "cancelled", refund_cents: 24000, cancellation_fee_cents: 0, cancelled_by: "customer" });
    expect(await payments(id)).toEqual(["succeeded:24000", "refunded:24000"]);
    expect(await available("CAR-001")).toBe(true);
    const kinds = ((await admin.from("notifications").select("kind").eq("user_id", fx.ids.partner1)).data ?? []).map((n) => n.kind);
    expect(kinds).toContain("partner.cancelled");
    // Cancelling twice is a no-op.
    expect((await cancel(id, fx.ids.customer1, "customer")).data).toMatchObject({ status: "cancelled", replay: true });
  });

  it("customer cancels inside 24 hours: one day's rate kept", async () => {
    const id = await book();
    const soon = new Date(Date.now() + 6 * 3600_000).toISOString();
    await admin.from("bookings").update({ pickup_at: soon }).eq("id", id);
    expect((await cancel(id, fx.ids.customer1, "customer")).data).toEqual({ status: "cancelled", refund_cents: 18000, fee_cents: 6000 });
    expect(await payments(id)).toEqual(["succeeded:24000", "refunded:18000"]);
  });

  it("partner cancels with a reason: customer refunded in full and told why", async () => {
    const id = await book();
    expect((await cancel(id, fx.ids.partner1, "partner")).error?.message).toMatch(/reason is required/);
    expect((await cancel(id, fx.ids.partner1, "partner", "Engine light came on")).data).toMatchObject({ refund_cents: 24000, fee_cents: 0 });
    const { data } = await admin.from("notifications").select("body").eq("user_id", fx.ids.customer1).eq("kind", "booking.cancelled").single();
    expect(data?.body).toContain("Engine light came on");
  });

  it("nobody else can cancel, and started trips cannot be cancelled", async () => {
    const id = await book();
    expect((await cancel(id, fx.ids.customer2, "customer")).error?.message).toMatch(/not found/);
    expect((await cancel(id, fx.ids.partner2, "partner", "not mine")).error?.message).toMatch(/not found/);
    await admin.from("bookings").update({ state: "active" }).eq("id", id);
    expect((await cancel(id, fx.ids.customer1, "customer")).data).toEqual({ status: "not_cancellable", state: "active" });
    // Clients cannot call it directly.
    const customer = await signIn("test.customer");
    expect((await customer.client.rpc("cancel_booking", { _booking: id, _actor: customer.userId, _role: "customer" })).error).not.toBeNull();
  });

  it("a pending request can be withdrawn for free", async () => {
    await admin.from("vehicles").update({ booking_mode: "request" }).eq("id", fx.vehicles["CAR-002"]);
    const id = await book("CAR-002");
    expect((await row(id)).state).toBe("pending_partner");
    expect((await cancel(id, fx.ids.customer1, "customer")).data).toMatchObject({ refund_cents: 27000, fee_cents: 0 });
    expect(await available("CAR-002")).toBe(true);
  });
});

describe("profile photos and demo accounts", () => {
  it("avatars bucket stores and serves a photo; profiles keep its URL", async () => {
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4b20000000049454e44ae426082", "hex");
    const path = `${fx.ids.customer1}/${randomUUID()}.png`;
    expect((await admin.storage.from("avatars").upload(path, png, { contentType: "image/png" })).error).toBeNull();
    const url = admin.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    expect((await fetch(url)).status).toBe(200);
    expect((await admin.from("profiles").update({ avatar_url: url }).eq("id", fx.ids.customer1)).error).toBeNull();
    expect((await admin.from("profiles").update({ avatar_url: "javascript:alert(1)" }).eq("id", fx.ids.customer1)).error).not.toBeNull();
    // A user cannot write avatar_url directly (only the server can).
    const customer = await signIn("test.customer");
    await customer.client.from("profiles").update({ avatar_url: "https://evil.example/x.png" }).eq("id", customer.userId);
    expect((await admin.from("profiles").select("avatar_url").eq("id", fx.ids.customer1).single()).data?.avatar_url).toBe(url);
    await admin.storage.from("avatars").remove([path]);
  });

  it("demo accounts are created once, repaired, and the partner gets three published cars", async () => {
    const { ensureDemoAccount, demoPassword } = await import("@/server/demo-accounts");
    await ensureDemoAccount(admin, "partner");
    await ensureDemoAccount(admin, "partner"); // idempotent
    await ensureDemoAccount(admin, "customer");
    const { data: partner } = await admin.from("partners").select("id, verification_status").eq("display_name", "Carrus Demo Fleet").single();
    expect(partner?.verification_status).toBe("verified");
    const { data: cars } = await admin.from("vehicles").select("lifecycle_status, booking_mode").eq("partner_id", partner!.id);
    expect(cars).toHaveLength(3);
    expect(cars!.every((c) => c.lifecycle_status === "published")).toBe(true);
    const session = await anon().auth.signInWithPassword({ email: "demo.partner@carrus.demo", password: demoPassword() });
    expect(session.error).toBeNull();
  });
});
