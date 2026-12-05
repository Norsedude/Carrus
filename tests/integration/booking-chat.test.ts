import { beforeEach, describe, expect, it } from "vitest";
import { getMessagePage, getMessages, listConversations, sendMessage } from "@/server/messages/service";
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
    expect(toHost).toMatchObject({ body: "Can I pick up at 9 instead of 10?", link: `/inbox/${id}`, booking_id: id });
    expect(toHost.title).toMatch(/^Message from .+ about #1004$/);
    const [toCustomer] = await notices(fx.ids.customer1);
    expect(toCustomer).toMatchObject({ link: `/inbox/${id}`, booking_id: id });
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


describe("conversation inbox", () => {
  it("lists conversations immediately without requiring a first message, including past trips", async () => {
    expect((await admin.from("profiles").update({ display_name: "Jordan Host", avatar_url: "https://example.test/avatar.jpg" }).eq("id", fx.ids.partner1)).error).toBeNull();
    expect((await admin.from("profiles").update({ display_name: "Casey Renter" }).eq("id", fx.ids.customer1)).error).toBeNull();
    const who = { userId: fx.ids.customer1, guestBookingIds: [] };
    const all = await listConversations(admin, who);
    const fresh = all.conversations.find((b) => b.id === fx.reservations["#1001"]);
    expect(fresh).toMatchObject({ last_message_body: null, unread: 0, viewer: "customer" });
    expect(fresh?.person).toEqual({ name: "Jordan Host", avatarUrl: "https://example.test/avatar.jpg" });
    const past = await listConversations(admin, who, 1, "history");
    expect(past.conversations.some((b) => b.id === fx.reservations["#1008"])).toBe(true);
    expect(past.conversations.every((b) => b.state === "completed")).toBe(true);
    const host = await listConversations(admin, { userId: fx.ids.partner1, guestBookingIds: [] });
    expect(host.conversations.some((b) => b.id === fresh?.id && b.viewer === "partner")).toBe(true);
    expect(host.conversations.find((b) => b.id === fresh?.id)?.person).toEqual({ name: "Casey Renter", avatarUrl: null });
  });

  it("scopes listings to the parties or signed guest booking IDs, and denies anonymous view reads", async () => {
    for (const userId of [fx.ids.customer2, fx.ids.partner2, fx.ids.admin]) {
      expect((await listConversations(admin, { userId, guestBookingIds: [] })).conversations).toEqual([]);
    }
    const guest = await listConversations(admin, { userId: null, guestBookingIds: [fx.reservations["#1004"]] });
    expect(guest.conversations.map((b) => b.id)).toEqual([fx.reservations["#1004"]]);
    expect((await listConversations(admin, { userId: null, guestBookingIds: [] })).conversations).toEqual([]);
    expect((await anon().from("booking_conversations").select("id")).error).not.toBeNull();
    const { client } = await signIn("test.customer2");
    expect((await client.from("booking_conversations").select("id")).data).toEqual([]);
  });

  it("shows new messages after 500 and can expand past the API's 1,000-row cap", async () => {
    const id = fx.reservations["#1004"];
    const start = Date.now() - 86400000;
    const rows = Array.from({ length: 1201 }, (_, i) => ({ booking_id: id, sender_id: fx.ids.customer1, sender_role: "customer", body: `History ${i}`, created_at: new Date(start + i * 1000).toISOString() }));
    expect((await admin.from("booking_messages").insert(rows)).error).toBeNull();
    expect(await sendMessage(admin, fx.ids.partner1, id, "Newest reply")).toEqual({ ok: true });
    const recent = await getMessagePage(admin, id);
    expect(recent.messages).toHaveLength(100);
    expect(recent.messages.at(-1)?.body).toBe("Newest reply");
    expect(recent.hasOlder).toBe(true);
    const all = await getMessagePage(admin, id, 1300);
    expect(all.messages).toHaveLength(1202);
    expect(all.messages[0].body).toBe("History 0");
    expect(all.hasOlder).toBe(false);
  });

  it("enforces the rate limit even when messages arrive concurrently", async () => {
    const results = await Promise.all(Array.from({ length: 25 }, (_, i) => sendMessage(admin, fx.ids.customer1, fx.reservations["#1004"], `Concurrent ${i}`)));
    expect(results.filter((r) => r.ok)).toHaveLength(20);
    expect(results.filter((r) => !r.ok)).toHaveLength(5);
  });
});
