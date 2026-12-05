import type { Metadata } from "next";
import { InboxPageContent, type InboxQuery } from "@/components/inbox-page";

export const metadata: Metadata = { title: "Conversation" };

export default async function ConversationPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<InboxQuery>;
}) {
  const { id } = await params;
  return <InboxPageContent id={id} query={await searchParams} />;
}
