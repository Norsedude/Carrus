import "server-only";
import type { HostProfile } from "@/components/listing-editor";
import type { Db } from "@/server/vehicles/repository";

/** How the partner appears on their listings, for the editor's live preview. */
export async function hostProfile(db: Db, partner: { id: string; display_name: string; kind: string; created_at: string }): Promise<HostProfile> {
  const { count } = await db.from("vehicles").select("id", { count: "exact", head: true }).eq("partner_id", partner.id).eq("lifecycle_status", "published");
  return {
    name: partner.display_name,
    kind: partner.kind,
    memberSince: new Date(partner.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "America/Los_Angeles" }),
    liveListings: count ?? 0,
  };
}
