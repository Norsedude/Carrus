import { beforeEach, describe, expect, it } from "vitest";
import { seedMateo } from "../../scripts/seed";
import { admin, signIn } from "./helpers";

// cancel_external_order: Carrus Fleet reservations follow the Carrus
// cancellation policy (D-034). The database function decides; these run it
// against real rows. Times are relative to the database clock.

let fx: Awaited<ReturnType<typeof seedMateo>>;
beforeEach(async () => {
  fx = await seedMateo(false);
});

const HOUR = 3_600_000;

async function order(pickupInHours: number, reference = `CX-${Math.random().toString(36).slice(2, 10).toUpperCase()}`) {
  const pickupAt = new Date(Date.now() + pickupInHours * HOUR);
  const returnAt = new Date(pickupAt.getTime() + 72 * HOUR);
  const { data, error } = await admin.from("external_demo_orders").insert({
    customer_id: fx.ids.customer1, provider_key: "public-demo", provider_name: "Carrus Fleet", provider_listing_id: "PUB-TEST",
    source_url: "https://commons.wikimedia.org/", pickup_at: pickupAt.toISOString(), return_at: returnAt.toISOString(),
    search_lat: 37.36, search_lng: -121.93, search_radius_miles: 25, listing_snapshot: { dailyRateCents: 4900 } as never,
    total_cents: 21952, state: "confirmed", confirmed_at: new Date().toISOString(), demo_reference: reference,
  }).select("id").single();
  if (error || !data) throw new Error(error?.message);
  return data.id;
}

const cancel = (id: string, actor = fx.ids.customer1, reason?: string) =>
  admin.rpc("cancel_external_order", { _order: id, _actor: actor, _reason: reason });

describe("cancel_external_order", () => {
  it("is free 24 hours or more before pickup, refunds in full and messages the customer", async () => {
    const id = await order(72, "CX-TEST0001");
    const { data, error } = await cancel(id, fx.ids.customer1, "Plans changed");
    expect(error).toBeNull();
    expect(data).toMatchObject({ status: "cancelled", fee_cents: 0, refund_cents: 21952 });
    const { data: row } = await admin.from("external_demo_orders").select("*").eq("id", id).single();
    expect(row).toMatchObject({ state: "cancelled", cancellation_fee_cents: 0, refund_cents: 21952, cancellation_reason: "Plans changed" });
    expect(row?.cancelled_at).not.toBeNull();
    const { data: notes } = await admin.from("notifications").select("kind, title, body, link").eq("external_order_id", id);
    expect(notes).toEqual([expect.objectContaining({ kind: "booking.cancelled", title: "You cancelled CX-TEST0001", link: `/external/confirmation/${id}` })]);
    expect(notes![0].body).toContain("refunded 219.52 USD in full");
  });

  it("keeps one day's rate inside 24 hours of pickup", async () => {
    const id = await order(2);
    expect((await cancel(id)).data).toMatchObject({ status: "cancelled", fee_cents: 4900, refund_cents: 17052 });
  });

  it("refuses once the pickup time has passed; a second cancel is a harmless replay", async () => {
    const started = await order(-1);
    expect((await cancel(started)).data).toMatchObject({ status: "not_cancellable" });
    expect((await admin.from("external_demo_orders").select("state").eq("id", started).single()).data?.state).toBe("confirmed");

    const id = await order(72);
    await cancel(id);
    expect((await cancel(id)).data).toMatchObject({ status: "cancelled", replay: true });
    const { count } = await admin.from("notifications").select("id", { count: "exact", head: true }).eq("external_order_id", id);
    expect(count).toBe(1);
  });

  it("only the order's customer can cancel, and only through the server", async () => {
    const id = await order(72);
    const { error } = await cancel(id, fx.ids.customer2);
    expect(error?.message).toContain("Reservation not found");
    const { client } = await signIn("test.customer");
    const direct = await client.rpc("cancel_external_order", { _order: id, _actor: fx.ids.customer1 });
    expect(direct.error).not.toBeNull();
    expect((await admin.from("external_demo_orders").select("state").eq("id", id).single()).data?.state).toBe("confirmed");
  });
});
