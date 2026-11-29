import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notifyPickupPrep } from "@/server/booking/pickup-prep";
import { createQuote, submitCheckout } from "@/server/booking/service";
import { seedMateo } from "../../scripts/seed";
import { MATEO, admin, anon, signIn } from "./helpers";

vi.mock("server-only", () => ({}));

let fx: Awaited<ReturnType<typeof seedMateo>>;

beforeEach(async () => {
  fx = await seedMateo(false);
});

async function book(code = "CAR-001") {
  const q = await createQuote(admin, { vehicleId: fx.vehicles[code], pickupAt: MATEO.pickup, returnAt: MATEO.ret, userId: fx.ids.customer1 });
  if (!q.ok) throw new Error(q.code);
  const out = await submitCheckout(admin, { userId: fx.ids.customer1, quoteId: q.quoteId, idempotencyKey: randomUUID(), cardNumber: "4242424242424242", contactName: "Casey Customer", contactPhone: "408-555-0101" });
  if (out.status !== "confirmed") throw new Error(out.status);
  return out.bookingId;
}

async function addPaperwork(bookingId: string) {
  const path = `${bookingId}/drivers_license-${randomUUID()}.pdf`;
  const up = await admin.storage.from("renter-documents").upload(path, new TextEncoder().encode("%PDF-1.4 demo"), { contentType: "application/pdf" });
  expect(up.error).toBeNull();
  expect((await admin.from("rental_agreements").insert({ booking_id: bookingId, version: "carrus-demo-v1", signer_name: "Casey Customer", signed_by: fx.ids.customer1 })).error).toBeNull();
  expect((await admin.from("renter_documents").insert({ booking_id: bookingId, kind: "drivers_license", storage_path: path, content_type: "application/pdf", size_bytes: 13, uploaded_by: fx.ids.customer1 })).error).toBeNull();
  return path;
}

describe("pickup preparation (agreement, renter documents, inbox)", () => {
  it("booking notifications are linked to their booking, and the prep reminder is sent once", async () => {
    const id = await book();
    const linked = (await admin.from("notifications").select("kind, booking_id").eq("booking_id", id)).data ?? [];
    expect(linked.map((n) => n.kind).sort()).toEqual(["booking.confirmed", "partner.booking"]);
    await notifyPickupPrep(admin, id);
    await notifyPickupPrep(admin, id);
    const prep = (await admin.from("notifications").select("user_id, link").eq("booking_id", id).eq("kind", "booking.prep")).data ?? [];
    expect(prep).toEqual([{ user_id: fx.ids.customer1, link: `/bookings/${id}/confirmation#get-ready` }]);
  });

  it("only the booking's customer, its partner and admins can read the agreement and documents", async () => {
    const id = await book();
    await addPaperwork(id);
    for (const [who, sees] of [["test.customer", 1], ["test.partner", 1], ["test.admin", 1], ["test.customer2", 0], ["test.partner2", 0]] as const) {
      const { client: db } = await signIn(who);
      expect((await db.from("rental_agreements").select("booking_id").eq("booking_id", id)).data, who).toHaveLength(sees);
      expect((await db.from("renter_documents").select("kind").eq("booking_id", id)).data, who).toHaveLength(sees);
    }
    expect((await anon().from("renter_documents").select("id")).data ?? []).toHaveLength(0);
  });

  it("renters cannot write paperwork directly; the bucket is private", async () => {
    const id = await book();
    const path = await addPaperwork(id);
    const { client: customer } = await signIn("test.customer");
    const forged = await customer.from("rental_agreements").insert({ booking_id: id, version: "x", signer_name: "Someone", signed_by: fx.ids.customer1 });
    expect(forged.error).not.toBeNull();
    const doc = await customer.from("renter_documents").insert({ booking_id: id, kind: "insurance", storage_path: `${id}/x.pdf`, content_type: "application/pdf", size_bytes: 1, uploaded_by: fx.ids.customer1 });
    expect(doc.error).not.toBeNull();
    // Neither the customer nor the public can read or list the file directly.
    expect((await customer.storage.from("renter-documents").download(path)).data).toBeNull();
    expect((await anon().storage.from("renter-documents").download(path)).data).toBeNull();
    expect((await customer.storage.from("renter-documents").upload(`${id}/evil.pdf`, new TextEncoder().encode("%PDF-"))).error).not.toBeNull();
    // The server's signed link works.
    const signed = await admin.storage.from("renter-documents").createSignedUrl(path, 60);
    expect((await fetch(signed.data!.signedUrl)).status).toBe(200);
  });

  it("one document per kind; kinds and types are checked by the database", async () => {
    const id = await book();
    await addPaperwork(id);
    const dup = await admin.from("renter_documents").insert({ booking_id: id, kind: "drivers_license", storage_path: `${id}/other.pdf`, content_type: "application/pdf", size_bytes: 5, uploaded_by: fx.ids.customer1 });
    expect(dup.error?.code).toBe("23505");
    const badKind = await admin.from("renter_documents").insert({ booking_id: id, kind: "passport", storage_path: `${id}/p.pdf`, content_type: "application/pdf", size_bytes: 5, uploaded_by: fx.ids.customer1 });
    expect(badKind.error).not.toBeNull();
    const badType = await admin.from("renter_documents").insert({ booking_id: id, kind: "insurance", storage_path: `${id}/i.exe`, content_type: "application/x-msdownload", size_bytes: 5, uploaded_by: fx.ids.customer1 });
    expect(badType.error).not.toBeNull();
  });

  it("partners can save pickup instructions on their own listing only", async () => {
    const { client: partner } = await signIn("test.partner");
    const ok = await partner.from("vehicles").update({ pickup_instructions: "Level 2, stall 14." }).eq("id", fx.vehicles["CAR-001"]).select("pickup_instructions");
    expect(ok.data).toEqual([{ pickup_instructions: "Level 2, stall 14." }]);
    const { client: other } = await signIn("test.partner2");
    const denied = await other.from("vehicles").update({ pickup_instructions: "Hijacked" }).eq("id", fx.vehicles["CAR-001"]).select("id");
    expect(denied.data ?? []).toHaveLength(0);
    const tooLong = await partner.from("vehicles").update({ pickup_instructions: "x".repeat(1001) }).eq("id", fx.vehicles["CAR-001"]);
    expect(tooLong.error).not.toBeNull();
  });
});
