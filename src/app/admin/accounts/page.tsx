import type { Metadata } from "next";
import { setAccountStatusAction, setAdminRoleAction } from "@/app/actions/admin";
import { ActionForm, AdminResult, AdminTable, FilterChips, SearchBox, tdCls } from "@/components/admin-ui";
import { Badge, PageShell, StateBadge } from "@/components/ui";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Accounts" };

const TZ = "America/Los_Angeles";
const FILTERS = [
  { value: "", label: "All" },
  { value: "customer", label: "Customers" },
  { value: "partner", label: "Partners" },
  { value: "admin", label: "Administrators" },
  { value: "suspended", label: "Suspended" },
];

type Account = { id: string; name: string; email: string; status: string; roles: string[]; joined: string; lastSignIn: string | null; phone: string | null };

/** HLR-A-02: suspend fraudulent or unsafe accounts, and manage who is an administrator. */
export default async function AdminAccountsPage({ searchParams }: { searchParams: Promise<{ filter?: string; q?: string; result?: string; detail?: string }> }) {
  const me = await requireRole("admin", "/admin/accounts");
  const { filter = "", q = "", result, detail } = await searchParams;
  const current = FILTERS.some((f) => f.value === filter) ? filter : "";
  const db = await createClient();
  const [{ data: profiles }, { data: roles }] = await Promise.all([
    db.from("profiles").select("id, display_name, phone, account_status, created_at").order("created_at", { ascending: false }).limit(1000),
    db.from("user_roles").select("user_id, role"),
  ]);
  // Emails and sign-in times live in Supabase Auth, readable only with the server key.
  const auth = new Map<string, { email: string; lastSignIn: string | null }>();
  const admin = createAdminClient();
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    for (const u of data.users) auth.set(u.id, { email: u.email ?? "", lastSignIn: u.last_sign_in_at ?? null });
    if (data.users.length < 200) break;
  }
  const rolesBy = new Map<string, string[]>();
  for (const r of roles ?? []) rolesBy.set(r.user_id, [...(rolesBy.get(r.user_id) ?? []), r.role]);
  const accounts: Account[] = (profiles ?? []).map((p) => ({
    id: p.id,
    name: p.display_name,
    email: auth.get(p.id)?.email ?? "",
    status: p.account_status,
    roles: rolesBy.get(p.id) ?? [],
    joined: p.created_at,
    lastSignIn: auth.get(p.id)?.lastSignIn ?? null,
    phone: p.phone,
  }));
  const matches = (a: Account, f: string) => !f || (f === "suspended" ? a.status === "suspended" : a.roles.includes(f));
  const term = q.toLowerCase();
  const list = accounts.filter((a) => matches(a, current) && (!term || a.name.toLowerCase().includes(term) || a.email.toLowerCase().includes(term)));
  const back = `/admin/accounts${current ? `?filter=${current}` : ""}`;

  return (
    <PageShell wide title="Accounts" intro="Everyone with a Carrus account. Suspending an account signs the person out everywhere and blocks sign-in until you reactivate it; their past reservations stay on record.">
      <div className="space-y-6">
        <AdminResult result={result} detail={detail} />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <FilterChips base="/admin/accounts" param="filter" current={current} keep={{ q }} options={FILTERS.map((f) => ({ ...f, count: accounts.filter((a) => matches(a, f.value)).length }))} />
          <SearchBox base="/admin/accounts" q={q} placeholder="Name or email" keep={{ filter: current }} />
        </div>
        <AdminTable head={["Person", "Roles", "Status", "Joined", "Last sign-in", "Actions"]} empty={list.length === 0 && (q ? `No accounts match “${q}”.` : "No accounts here.")}>
          {list.map((a) => {
            const self = a.id === me.id;
            const isAdmin = a.roles.includes("admin");
            return (
              <tr key={a.id} data-testid="account-row" data-email={a.email}>
                <td className={tdCls}>
                  <p className="font-medium text-gray-900">{a.name || "No name"}{self && <span className="ml-2"><Badge tone="blue">You</Badge></span>}</p>
                  <p className="break-all text-xs text-gray-600">{a.email}{a.phone ? ` · ${a.phone}` : ""}</p>
                </td>
                <td className={tdCls}>
                  <div className="flex flex-wrap gap-1">
                    {a.roles.map((r) => <Badge key={r} tone={r === "admin" ? "amber" : r === "partner" ? "blue" : "neutral"}>{r === "admin" ? "Administrator" : r === "partner" ? "Partner" : "Customer"}</Badge>)}
                  </div>
                </td>
                <td className={tdCls}>{a.status === "suspended" ? <StateBadge state="suspended" /> : <Badge tone="green">Active</Badge>}</td>
                <td className={`${tdCls} whitespace-nowrap`}>{formatDateTime(a.joined, TZ)}</td>
                <td className={`${tdCls} whitespace-nowrap`}>{a.lastSignIn ? formatDateTime(a.lastSignIn, TZ) : "Never"}</td>
                <td className={`${tdCls} min-w-72`}>
                  {self ? (
                    <p className="text-xs text-gray-600">Another administrator has to change your own account.</p>
                  ) : (
                    <div className="space-y-2">
                      {a.status === "suspended" ? (
                        <ActionForm action={setAccountStatusAction} hidden={{ userId: a.id, status: "active" }} back={back} label="Reactivate" tone="primary" reason="optional" />
                      ) : (
                        <ActionForm action={setAccountStatusAction} hidden={{ userId: a.id, status: "suspended" }} back={back} label="Suspend" tone="danger" reason="required" />
                      )}
                      <ActionForm action={setAdminRoleAction} hidden={{ userId: a.id, grant: String(!isAdmin) }} back={back} label={isAdmin ? "Remove administrator" : "Make administrator"} />
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </AdminTable>
      </div>
    </PageShell>
  );
}
