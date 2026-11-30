import { z } from "zod";
import { SUPPORT_TOPIC_VALUES, type SupportTopic } from "@/lib/support";

export type SupportField = "name" | "email" | "topic" | "message";
export type SupportValues = Record<SupportField, string>;
export type SupportErrors = Partial<Record<SupportField, string>>;

const schema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80, "Keep your name under 80 characters."),
  email: z.string().trim().toLowerCase().max(254, "That email address is too long.").pipe(z.email("Enter a valid email address.")),
  topic: z.enum(SUPPORT_TOPIC_VALUES, { error: "Choose what this is about." }),
  message: z.string().trim().min(10, "Tell us a bit more (at least 10 characters).").max(2000, "Keep your message under 2,000 characters."),
});

export type ValidSupportMessage = { name: string; email: string; topic: SupportTopic; message: string };

export function validateSupportMessage(raw: Partial<SupportValues>): { ok: true; data: ValidSupportMessage } | { ok: false; fieldErrors: SupportErrors } {
  const parsed = schema.safeParse({ name: raw.name ?? "", email: raw.email ?? "", topic: raw.topic ?? "", message: raw.message ?? "" });
  if (parsed.success) return { ok: true, data: parsed.data };
  const fieldErrors: SupportErrors = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0] as SupportField | undefined;
    if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { ok: false, fieldErrors };
}
