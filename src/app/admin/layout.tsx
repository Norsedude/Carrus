import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin-nav";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

// Each admin page still checks the role itself (requireRole); this layout only
// draws the section tabs, and only for administrators.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user?.roles.includes("admin")) return children;
  const db = await createClient();
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const [partners, listings, disputes, support] = await Promise.all([
    count(db.from("partners").select("id", { count: "exact", head: true }).eq("verification_status", "pending")),
    count(db.from("vehicles").select("id", { count: "exact", head: true }).eq("lifecycle_status", "pending_review")),
    count(db.from("disputes").select("id", { count: "exact", head: true }).eq("status", "under_review")),
    count(db.from("support_requests").select("id", { count: "exact", head: true }).eq("status", "open")),
  ]);
  return (
    <>
      <AdminNav
        tabs={[
          { href: "/admin", label: "Overview" },
          { href: "/admin/disputes", label: "Disputes", count: disputes },
          { href: "/admin/partners", label: "Partners", count: partners },
          { href: "/admin/listings", label: "Listings", count: listings },
          { href: "/admin/reservations", label: "Reservations" },
          { href: "/admin/accounts", label: "Accounts" },
          { href: "/admin/support", label: "Support", count: support },
          { href: "/admin/reports", label: "Reports" },
          { href: "/admin/audit", label: "Audit log" },
        ]}
      />
      {children}
    </>
  );
}
