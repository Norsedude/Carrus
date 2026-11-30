import { beforeEach, describe, expect, it } from "vitest";
import { fileDispute, getDisputes, resolveDispute } from "@/server/disputes/service";
import { getCharges } from "@/server/inspections/service";
import { seedSanjay } from "../../scripts/seed";
import { admin, anon, signIn } from "./helpers";

// F8 disputes, against the local Supabase stack with the Sanjay fixture
// profile (test data Table 4): #1008, #1009 and #1011 completed with $40.00
// fuel and $50.00 cleaning fees ($446.40 charged); #1010 likewise with
// dispute #D-2001 on the cleaning fee under review. #1011 was returned 8 days
// ago, the others 3 days ago.

let fx: Awaited<ReturnType<typeof seedSanjay>>;

const REASON_DS01 = "The interior was clean at return; see my photos.";
const disputesOn = async (ref: string) => getDisputes(admin, fx.reservations[ref]);
const cleaning = async (ref: string) => (await getCharges(admin, fx.reservations[ref])).find((c) => c.kind === "cleaning")!;
const totalCharged = async (ref: string) => {
  const { data } = await admin.from("bookings").select("total_cents").eq("reference", ref).single();
  const charged = (await getCharges(admin, fx.reservations[ref])).filter((c) => c.status === "charged");
  return data!.total_cents + charged.reduce((s, c) => s + c.amountCents, 0);
};
const notices = async (userId: string, kind: string) =>
  (await admin.from("notifications").select("title, body, link").eq("user_id", userId).eq("kind", kind)).data ?? [];
const d2001 = async () => (await admin.from("disputes").select("id").eq("reference", "D-2001").single()).data!.id;

beforeEach(async () => {
  fx = await seedSanjay();
});

describe("Table 4 fixtures for F8", () => {
  it("seeds #1008-#1011 as completed with $446.40 charged, and #D-2001 under review on #1010", async () => {
    for (const ref of ["#1008", "#1009", "#1011"]) expect(await totalCharged(ref)).toBe(44640);
    expect((await cleaning("#1010")).status).toBe("on_hold");
    const [open] = await disputesOn("#1010");
    expect(open).toMatchObject({ reference: "D-2001", chargeKind: "cleaning", amountCents: 5000, status: "under_review" });
  });
});

describe("TC-DS01: the customer disputes the cleaning fee on #1008", () => {
  it("creates #D-2002, puts the fee on hold and notifies the admin", async () => {
    expect(await fileDispute(admin, fx.ids.customer1, fx.reservations["#1008"], "cleaning", REASON_DS01)).toEqual({ ok: true, reference: "D-2002" });
    expect((await cleaning("#1008")).status).toBe("on_hold");
    const [d] = await disputesOn("#1008");
    expect(d).toMatchObject({ reference: "D-2002", status: "under_review", reason: REASON_DS01 });
    const [adminNotice] = await notices(fx.ids.admin, "dispute.filed");
    expect(adminNotice.title).toBe("Dispute #D-2002 on #1008");
    expect(adminNotice.link).toBe(`/admin/disputes/${d.id}`);
    // The fuel fee is untouched and the on-hold fee is no longer counted.
    expect((await getCharges(admin, fx.reservations["#1008"])).find((c) => c.kind === "fuel")!.status).toBe("charged");
    expect(await totalCharged("#1008")).toBe(39640);
  });
  it("cannot dispute the same fee twice", async () => {
    await fileDispute(admin, fx.ids.customer1, fx.reservations["#1008"], "cleaning", REASON_DS01);
    expect(await fileDispute(admin, fx.ids.customer1, fx.reservations["#1008"], "cleaning", REASON_DS01)).toMatchObject({ ok: false, message: "This fee was already disputed" });
  });
});

describe("TC-DS02: the admin reverses #D-2001 on #1010", () => {
  it("reverses the $50.00 fee, changes the total to $396.40 and logs the decision", async () => {
    const { client, userId } = await signIn("test.admin");
    const id = await d2001();
    expect(await resolveDispute(client, id, "reverse", "Return photos show a clean interior.")).toEqual({ ok: true, reference: "D-2001" });
    expect((await cleaning("#1010")).status).toBe("reversed");
    expect(await totalCharged("#1010")).toBe(39640);
    const { data: d } = await admin.from("disputes").select("status, decision, decision_reason, decided_by, decided_at").eq("id", id).single();
    expect(d).toMatchObject({ status: "resolved", decision: "reverse", decision_reason: "Return photos show a clean interior.", decided_by: userId });
    expect(d!.decided_at).not.toBeNull();
    const { data: audit } = await admin.from("audit_events").select("actor_id, action, reason").eq("target_id", id);
    expect(audit).toEqual([{ actor_id: userId, action: "dispute.reversed", reason: "D-2001: Return photos show a clean interior." }]);
    const [customerNotice] = await notices(fx.ids.customer1, "dispute.resolved");
    expect(customerNotice.body).toContain("was reversed and refunded");
    expect(await notices(fx.ids.partner1, "dispute.resolved")).toHaveLength(1);
  });
  it("Keep charge puts the fee back in the total", async () => {
    const { client } = await signIn("test.admin");
    expect((await resolveDispute(client, await d2001(), "keep", "The return photo shows a dirty interior.")).ok).toBe(true);
    expect((await cleaning("#1010")).status).toBe("charged");
    expect(await totalCharged("#1010")).toBe(44640);
  });
  it("requires a decision and a reason, and only an administrator can decide", async () => {
    const { client } = await signIn("test.admin");
    const id = await d2001();
    expect(await resolveDispute(client, id, "", "short")).toEqual({
      ok: false, fieldErrors: { decision: "Choose Reverse charge or Keep charge", reason: "Enter a reason (at least 10 characters)." },
    });
    for (const name of ["test.customer", "test.partner"] as const) {
      const other = await signIn(name);
      expect(await resolveDispute(other.client, id, "reverse", "Return photos show a clean interior.")).toMatchObject({ ok: false });
    }
    expect((await anon().rpc("resolve_dispute", { _dispute: id, _decision: "reverse", _reason: "Return photos show a clean interior." })).error).not.toBeNull();
    expect((await cleaning("#1010")).status).toBe("on_hold");
  });
  it("cannot be decided twice", async () => {
    const { client } = await signIn("test.admin");
    const id = await d2001();
    await resolveDispute(client, id, "reverse", "Return photos show a clean interior.");
    expect(await resolveDispute(client, id, "keep", "Changing the decision afterwards.")).toMatchObject({ ok: false, message: "This dispute was already resolved." });
  });
});

describe("TC-DS03: a blank or short reason is refused on #1009", () => {
  it("blocks both attempts and creates no dispute", async () => {
    for (const reason of ["", "short"]) {
      expect(await fileDispute(admin, fx.ids.customer1, fx.reservations["#1009"], "cleaning", reason)).toEqual({
        ok: false, fieldErrors: { reason: "Enter a reason (at least 10 characters)." },
      });
    }
    expect(await disputesOn("#1009")).toEqual([]);
    expect((await cleaning("#1009")).status).toBe("charged");
  });
});

describe("TC-DS04: #1011 was returned 8 days ago", () => {
  it("refuses the dispute because the 7-day window has ended", async () => {
    expect(await fileDispute(admin, fx.ids.customer1, fx.reservations["#1011"], "cleaning", REASON_DS01)).toEqual({
      ok: false, message: "The 7-day dispute window has ended", fieldErrors: {},
    });
    expect(await disputesOn("#1011")).toEqual([]);
  });
});

describe("who can see and file disputes", () => {
  it("only the booking's customer can file one", async () => {
    for (const userId of [fx.ids.customer2, fx.ids.partner1]) {
      expect(await fileDispute(admin, userId, fx.reservations["#1008"], "cleaning", REASON_DS01)).toMatchObject({ ok: false, message: "Reservation not found." });
    }
    const { client } = await signIn("test.customer");
    const direct = await client.rpc("file_dispute", { _actor: fx.ids.customer1, _booking: fx.reservations["#1008"], _charge_kind: "cleaning", _reason: REASON_DS01 });
    expect(direct.error).not.toBeNull();
    expect(await disputesOn("#1008")).toEqual([]);
  });
  it("the customer, the partner and admins see #D-2001; nobody else does", async () => {
    const id = fx.reservations["#1010"];
    for (const name of ["test.customer", "test.partner", "test.admin"] as const) {
      const { client } = await signIn(name);
      expect((await getDisputes(client, id)).map((d) => d.reference)).toEqual(["D-2001"]);
    }
    for (const name of ["test.customer2", "test.partner2"] as const) {
      const { client } = await signIn(name);
      expect(await getDisputes(client, id)).toEqual([]);
    }
    const { client } = await signIn("test.customer");
    expect((await client.from("disputes").update({ status: "resolved" }).eq("booking_id", id).select()).data ?? []).toEqual([]);
  });
});
