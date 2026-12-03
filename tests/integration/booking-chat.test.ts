import { beforeEach, describe, expect, it } from "vitest";
import { getMessages, sendMessage } from "@/server/messages/service";
import { seedSanjay } from "../../scripts/seed";
import { admin, anon, signIn } from "./helpers";

// Chat between a reservation's customer and its host, on Sanjay fixture #1004
// (active, test.customer and the verified test partner).

let fx: Awaited<ReturnType<typeof seedSanjay>>;
const notices = async (userId: string) =>
  (await admin.from("notifications").select("title, body, link, booking_id").eq("user_id", userId).eq("kind", "booking.message")).data ?? [];

beforeEach(async () => {
  fx = await seedSanjay();
});

describe("customer and host chat", () => {
  it("delivers a question and a reply, in order, and notifies the other side", async () => {
    const id = fx.reservations["#1004"];
    expect(await sendMessage(admin, fx.ids.customer1, id, "  Can I pick up at 9 instead of 10?  ")).toEqual({ ok: true });
    expect(await sendMessage(admin, fx.ids.partner1, id, "Yes, 9 works. The keys are in the lockbox.")).toEqual({ ok: true });
    const msgs = await getMessages(admin, id);
    expect(msgs.map((m) => [m.senderRole, m.body])).toEqual([
      ["customer", "Can I pick up at 9 instead of 10?"],
      ["partner", "Yes, 9 works. The keys are in the lockbox."],
    ]);
    const [toHost] = await notices(fx.ids.partner1);
    expect(toHost).toMatchObject({ body: "Can I pick up at 9 instead of 10?", link: `/partner/reservations/${id}#messages`, booking_id: id });
    expect(toHost.title).toMatch(/^Message from .+ about #1004$/);
    const [toCustomer] = await notices(fx.ids.customer1);
    expect(toCustomer).toMatchObject({ link: `/bookings/${id}/confirmation#messages`, booking_id: id });
  });

  it("only the reservation's customer and host can send", async () => {
    const id = fx.reservations["#1004"];
    for (const userId of [fx.ids.customer2, fx.ids.partner2, fx.ids.admin]) {
      expect(await sendMessage(admin, userId, id, "Hello there")).toEqual({ ok: false, message: "Reservation not found." });
    }
    const { client } = await signIn("test.customer");
    expect((await client.rpc("send_booking_message", { _actor: fx.ids.customer1, _booking: id, _body: "Hi" })).error).not.toBeNull();
    expect(await getMessages(admin, id)).toEqual([]);
  });

  it("refuses blank and over-long messages", async () => {
    const id = fx.reservations["#1004"];
    expect(await sendMessage(admin, fx.ids.customer1, id, "   ")).toEqual({ ok: false, message: "Write a message first." });
    expect(await sendMessage(admin, fx.ids.customer1, id, "x".repeat(2001))).toEqual({ ok: false, message: "Keep messages under 2,000 characters." });
  });

  it("is readable by the customer, the host and admins only", async () => {
    const id = fx.reservations["#1004"];
    await sendMessage(admin, fx.ids.customer1, id, "Is there a child seat?");
    for (const name of ["test.customer", "test.partner", "test.admin"] as const) {
      const { client } = await signIn(name);
      expect((await getMessages(client, id)).map((m) => m.body)).toEqual(["Is there a child seat?"]);
    }
    for (const name of ["test.customer2", "test.partner2"] as const) {
      const { client } = await signIn(name);
      expect(await getMessages(client, id)).toEqual([]);
    }
    expect((await anon().from("booking_messages").select("id")).data ?? []).toEqual([]);
    const { client } = await signIn("test.customer");
    const forged = await client.from("booking_messages").insert({ booking_id: id, sender_id: fx.ids.customer1, sender_role: "partner", body: "fake" });
    expect(forged.error).not.toBeNull();
  });

  it("stays open 30 days after the return, then closes", async () => {
    const id = fx.reservations["#1008"];
    expect(await sendMessage(admin, fx.ids.customer1, id, "Thanks for the car!")).toEqual({ ok: true });
    await admin.from("bookings").update({ returned_at: new Date(Date.now() - 31 * 86_400_000).toISOString() }).eq("id", id);
    expect(await sendMessage(admin, fx.ids.customer1, id, "One more question")).toEqual({ ok: false, message: "Messaging is closed for this reservation." });
  });
});
