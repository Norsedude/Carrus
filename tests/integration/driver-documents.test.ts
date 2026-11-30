import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmExternalDemoOrder, createExternalDemoOrder } from "@/server/booking/external-demo";
import { notifyOrderConfirmed } from "@/server/booking/external-trip";
import { loadPaperwork, missingDriverDocuments, orderDocumentKinds, profileDocumentKinds } from "@/server/booking/pickup-prep";
import { saveDriverDocument } from "@/server/driver-documents";
import { createQuote, submitCheckout } from "@/server/booking/service";
import { seedMateo } from "../../scripts/seed";
import { MATEO, addProfileDocuments, admin, anon, signIn } from "./helpers";

vi.mock("server-only", () => ({}));

let fx: Awaited<ReturnType<typeof seedMateo>>;
const originalMode = process.env.PROVIDER_MODE;

beforeEach(async () => {
  fx = await seedMateo(false);
});
afterEach(() => {
  if (originalMode === undefined) delete process.env.PROVIDER_MODE;
  else process.env.PROVIDER_MODE = originalMode;
});

async function book(code = "CAR-001") {
  const q = await createQuote(admin, { vehicleId: fx.vehicles[code], pickupAt: MATEO.pickup, returnAt: MATEO.ret, userId: fx.ids.customer1 });
  if (!q.ok) throw new Error(q.code);
  const out = await submitCheckout(admin, { userId: fx.ids.customer1, quoteId: q.quoteId, idempotencyKey: randomUUID(), cardNumber: "4242424242424242", contactName: "Casey Customer", contactPhone: "408-555-0101" });
  if (out.status !== "confirmed") throw new Error(out.status);
  const { data } = await admin.from("bookings").select("id, customer_id").eq("id", out.bookingId).single();
  return data!;
}

const query = { pickupAt: MATEO.pickup, returnAt: MATEO.ret, coordinates: { lat: 37.3639, lng: -121.9289 }, radiusMiles: 25 };

describe("driver documents on the profile", () => {
  it("count for every reservation; a document uploaded for one booking wins", async () => {
    const b = await book();
    expect(await missingDriverDocuments(admin, b)).toEqual(["drivers_license", "insurance"]);
    await addProfileDocuments(fx.ids.customer1, ["drivers_license"]);
    expect(await missingDriverDocuments(admin, b)).toEqual(["insurance"]);
    await addProfileDocuments(fx.ids.customer1, ["insurance"]);
    expect(await missingDriverDocuments(admin, b)).toEqual([]);

    const paperwork = await loadPaperwork(admin, b);
    expect(paperwork.documents.map((d) => [d.kind, d.source]).sort()).toEqual([["drivers_license", "profile"], ["insurance", "profile"]]);
    expect(paperwork.documents.every((d) => d.url?.startsWith("http"))).toBe(true);

    const path = `${b.id}/insurance-${randomUUID()}.pdf`;
    await admin.storage.from("renter-documents").upload(path, new TextEncoder().encode("%PDF-1.4"), { contentType: "application/pdf" });
    await admin.from("renter_documents").insert({ booking_id: b.id, kind: "insurance", storage_path: path, content_type: "application/pdf", size_bytes: 8, uploaded_by: fx.ids.customer1 });
    const again = await loadPaperwork(admin, b);
    expect(again.documents.find((d) => d.kind === "insurance")?.source).toBe("booking");
  });

  it("only the owner (and admins) can read the rows; nobody writes them directly", async () => {
    await addProfileDocuments(fx.ids.customer1);
    for (const [who, sees] of [["test.customer", 2], ["test.admin", 2], ["test.customer2", 0], ["test.partner", 0]] as const) {
      const { client } = await signIn(who);
      expect((await client.from("profile_documents").select("kind").eq("user_id", fx.ids.customer1)).data, who).toHaveLength(sees);
    }
    expect((await anon().from("profile_documents").select("kind")).data ?? []).toHaveLength(0);
    const { client: customer } = await signIn("test.customer");
    const forged = await customer.from("profile_documents").upsert({ user_id: fx.ids.customer1, kind: "insurance", storage_path: "profiles/x/y.pdf", content_type: "application/pdf", size_bytes: 1 });
    expect(forged.error).not.toBeNull();
  });
});

describe("external-source reservations", () => {
  it("checkout keeps the card's last four, a CX reference, and sends the confirmation and document reminder once", async () => {
    process.env.PROVIDER_MODE = "native+demo";
    const orderId = await createExternalDemoOrder(admin, { userId: fx.ids.customer1, providerKey: "demo-external", listingId: "DEMO-EXT-1", query });
    expect(orderId).toBeTruthy();
    expect(await confirmExternalDemoOrder(admin, { orderId: orderId!, userId: fx.ids.customer1, name: "Casey Customer", phone: "408-555-0101", cardNumber: "4242 4242 4242 4242" })).toBe("confirmed");
    const { data: order } = await admin.from("external_demo_orders").select("card_last4, demo_reference").eq("id", orderId!).single();
    expect(order).toMatchObject({ card_last4: "4242" });
    expect(order?.demo_reference).toMatch(/^CX-[0-9A-F]{8}$/);

    await notifyOrderConfirmed(admin, orderId!);
    const { data: notes } = await admin.from("notifications").select("kind, user_id, link").eq("external_order_id", orderId!).order("kind");
    expect(notes).toEqual([
      { kind: "booking.confirmed", user_id: fx.ids.customer1, link: `/external/confirmation/${orderId}` },
      { kind: "booking.prep", user_id: fx.ids.customer1, link: `/external/confirmation/${orderId}#get-ready` },
    ]);
  });

  it("skips the document reminder when the profile is complete", async () => {
    process.env.PROVIDER_MODE = "native+demo";
    await addProfileDocuments(fx.ids.customer1);
    const orderId = await createExternalDemoOrder(admin, { userId: fx.ids.customer1, providerKey: "demo-external", listingId: "DEMO-EXT-1", query });
    await confirmExternalDemoOrder(admin, { orderId: orderId!, userId: fx.ids.customer1, name: "Casey Customer", phone: "408-555-0101", cardNumber: "4242424242424242" });
    const { data: notes } = await admin.from("notifications").select("kind").eq("external_order_id", orderId!);
    expect((notes ?? []).map((n) => n.kind)).toEqual(["booking.confirmed"]);
  });
});

describe("documents submitted after booking", () => {
  const pdf = { bytes: new TextEncoder().encode("%PDF-1.4 checkout"), mime: "application/pdf" as const, ext: "pdf", size: 17 };

  it("a guest's documents belong to their reservation and never change the account profile", async () => {
    process.env.PROVIDER_MODE = "native+demo";
    const orderId = (await createExternalDemoOrder(admin, { userId: fx.ids.customer1, providerKey: "demo-external", listingId: "DEMO-EXT-1", query }))!;
    const target = { kind: "order" as const, orderId, uploadedBy: fx.ids.customer1 };
    expect(await saveDriverDocument(admin, target, "drivers_license", pdf)).toEqual({ ok: true, replaced: false });
    expect(await saveDriverDocument(admin, target, "drivers_license", pdf)).toEqual({ ok: true, replaced: true });
    expect((await admin.from("renter_documents").select("kind").eq("external_order_id", orderId)).data).toHaveLength(1);
    expect((await admin.from("profile_documents").select("kind").eq("user_id", fx.ids.customer1)).data).toEqual([]);
    expect((await orderDocumentKinds(admin, [{ id: orderId, customer_id: fx.ids.customer1 }])).get(orderId)).toEqual(["drivers_license"]);
    expect(await profileDocumentKinds(admin, [fx.ids.customer1])).toEqual(new Map());

    // Only the order's customer (and admins) can read the row; a document cannot belong to two reservations.
    for (const [who, sees] of [["test.customer", 1], ["test.customer2", 0], ["test.partner", 0], ["test.admin", 1]] as const) {
      const { client } = await signIn(who);
      expect((await client.from("renter_documents").select("kind").eq("external_order_id", orderId)).data, who).toHaveLength(sees);
    }
    const b = await book();
    const both = await admin.from("renter_documents").insert({ booking_id: b.id, external_order_id: orderId, kind: "insurance", storage_path: `x/${randomUUID()}.pdf`, content_type: "application/pdf", size_bytes: 1, uploaded_by: fx.ids.customer1 });
    expect(both.error).not.toBeNull();
  });

  it("an account's documents go on its profile and complete every reservation, including later ones", async () => {
    const first = await book();
    await saveDriverDocument(admin, { kind: "profile", userId: fx.ids.customer1 }, "drivers_license", pdf);
    expect(await missingDriverDocuments(admin, first)).toEqual(["insurance"]);
    await saveDriverDocument(admin, { kind: "profile", userId: fx.ids.customer1 }, "insurance", pdf);
    expect(await missingDriverDocuments(admin, first)).toEqual([]);
    const later = await book("CAR-002");
    expect(await missingDriverDocuments(admin, later)).toEqual([]);
  });
});
