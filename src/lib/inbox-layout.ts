export type InboxLayout = { left: number; right: number; split: number };
export const DEFAULT_INBOX_LAYOUT: InboxLayout = { left: 256, right: 280, split: 50 };
export const INBOX_LAYOUT_KEY = "carrus-inbox-layout-v1";
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export function normalizeInboxLayout(value: unknown): InboxLayout {
  const v = value && typeof value === "object" ? value as Partial<InboxLayout> : {};
  const number = (key: keyof InboxLayout, min: number, max: number) => typeof v[key] === "number" && Number.isFinite(v[key]) ? clamp(v[key]!, min, max) : DEFAULT_INBOX_LAYOUT[key];
  return { left: number("left", 180, 480), right: number("right", 220, 520), split: number("split", 20, 80) };
}

/** Keep the conversation usable when a saved desktop layout opens on a laptop. */
export function fitInboxLayout(preferred: InboxLayout, width: number): InboxLayout {
  const layout = normalizeInboxLayout(preferred);
  if (width <= 0) return layout;
  const sides = Math.max(400, width - 320 - 20);
  const left = Math.min(layout.left, sides - 220);
  return { left, right: Math.min(layout.right, sides - left), split: layout.split };
}
