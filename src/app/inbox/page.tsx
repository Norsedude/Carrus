import type { Metadata } from "next";
import { InboxPageContent, type InboxQuery } from "@/components/inbox-page";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<InboxQuery> }) {
  return <InboxPageContent query={await searchParams} />;
}
