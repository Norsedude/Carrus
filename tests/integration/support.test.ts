import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { seedMateo } from "../../scripts/seed";
import { admin, anon, signIn } from "./helpers";

// Support tickets: administrators can move them between statuses and can
// permanently delete them (spam, abuse, test messages). Runs through RLS as
// real signed-in users.

let fx: Awaited<ReturnType<typeof seedMateo>>;

beforeAll(async () => {
  fx = await seedMateo(false);
});

const MESSAGE = "This is an inappropriate test message that should not be kept.";

async function ticket(userId: string | null = null) {
  const { data, error } = await admin
    .from("support_requests")
    .insert({ user_id: userId, name: "Ticket Sender", email: "sender@example.com", topic: "other", message: MESSAGE })
    .select("id, ticket_number")
    .single();
  if (error || !data) throw new Error(`insert ticket: ${error?.message}`);
  return data;
}
const exists = async (id: string) => ((await admin.from("support_requests").select("id").eq("id", id)).data ?? []).length === 1;

describe("support ticket deletion", () => {
  it("an administrator permanently deletes a ticket; the audit log keeps only the number and reason", async () => {
    const t = await ticket(fx.ids.customer1);
    const { client } = await signIn("test.admin");

    const { data, error } = await client.rpc("admin_delete_support_request", { _request: t.id, _reason: "  Spam  " });
    expect(error).toBeNull();
    expect(data).toBe(t.ticket_number);
    expect(await exists(t.id)).toBe(false);

    const audit = (await admin.from("audit_events").select("action, target_type, target_id, reason").eq("target_id", t.id)).data ?? [];
    expect(audit).toEqual([{ action: "support.deleted", target_type: "support_request", target_id: t.id, reason: `Ticket #${t.ticket_number}: Spam` }]);
    expect(JSON.stringify(audit)).not.toContain(MESSAGE);

    // The sender no longer sees it either.
    const { client: sender } = await signIn("test.customer");
    expect((await sender.from("support_requests").select("id").eq("id", t.id)).data).toEqual([]);
  });

  it("works without a reason, and a second delete reports the ticket is gone", async () => {
    const t = await ticket();
    const { client } = await signIn("test.admin");
    expect((await client.rpc("admin_delete_support_request", { _request: t.id })).error).toBeNull();
    const { reason } = (await admin.from("audit_events").select("reason").eq("target_id", t.id).single()).data!;
    expect(reason).toBe(`Ticket #${t.ticket_number}`);

    const again = await client.rpc("admin_delete_support_request", { _request: t.id });
    expect(again.error?.message).toMatch(/not found/);
    expect((await client.rpc("admin_delete_support_request", { _request: randomUUID() })).error?.message).toMatch(/not found/);
  });

  it("customers, partners and visitors cannot delete tickets, even their own", async () => {
    const t = await ticket(fx.ids.customer1);
    const customer = await signIn("test.customer");
    const partner = await signIn("test.partner");

    expect((await customer.client.rpc("admin_delete_support_request", { _request: t.id })).error?.message).toMatch(/Administrator access required/);
    expect((await partner.client.rpc("admin_delete_support_request", { _request: t.id })).error?.message).toMatch(/Administrator access required/);
    expect((await anon().rpc("admin_delete_support_request", { _request: t.id })).error).not.toBeNull();
    // Direct table deletes are not granted either.
    await customer.client.from("support_requests").delete().eq("id", t.id);
    expect(await exists(t.id)).toBe(true);
  });

  it("status changes still work alongside deletion", async () => {
    const t = await ticket();
    const { client } = await signIn("test.admin");
    expect((await client.rpc("admin_set_support_status", { _request: t.id, _status: "answered" })).error).toBeNull();
    expect((await admin.from("support_requests").select("status").eq("id", t.id).single()).data).toEqual({ status: "answered" });
  });
});
