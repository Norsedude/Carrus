"use client";

import { createContext, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties, type PointerEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, GripVertical, GripHorizontal, RotateCcw } from "lucide-react";
import { InboxRefresh } from "@/components/inbox-refresh";
import { DEFAULT_INBOX_LAYOUT, INBOX_LAYOUT_KEY, fitInboxLayout, normalizeInboxLayout, type InboxLayout } from "@/lib/inbox-layout";

type Pane = "conversations" | "chat" | "tasks" | "updates";
export const InboxChatVisible = createContext(true);

export function InboxWorkspace({ sidebar, tasks, updates, children, activeId, unread, guest, backHref = "/inbox" }: {
  sidebar: ReactNode; tasks: ReactNode; updates: ReactNode; children: ReactNode;
  activeId?: string; unread: number; guest: boolean; backHref?: string;
}) {
  const [pane, setPane] = useState<Pane>("chat");
  const [wide, setWide] = useState(false);
  const root = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState(0);
  const [layout, setLayout] = useState<InboxLayout>(DEFAULT_INBOX_LAYOUT);
  const preferred = useRef(DEFAULT_INBOX_LAYOUT);
  const drag = useRef<{ axis: keyof InboxLayout; start: number; initial: number } | null>(null);
  const sizes = fitInboxLayout(layout, frameWidth);

  const updateLayout = (next: InboxLayout, persist = true) => {
    const value = normalizeInboxLayout(next);
    preferred.current = value;
    setLayout(value);
    if (persist) { try { localStorage.setItem(INBOX_LAYOUT_KEY, JSON.stringify(value)); } catch { /* Preferences are optional. */ } }
  };
  const beginResize = (event: PointerEvent<HTMLDivElement>, axis: keyof InboxLayout) => {
    if (event.button !== 0) return;
    event.preventDefault(); event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { axis, start: axis === "split" ? event.clientY : event.clientX, initial: sizes[axis] };
  };
  const moveResize = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current) return;
    const delta = current.axis === "split" ? (event.clientY - current.start) / Math.max(1, frame.current?.clientHeight ?? 1) * 100 : (event.clientX - current.start) * (current.axis === "right" ? -1 : 1);
    updateLayout(fitInboxLayout({ ...preferred.current, [current.axis]: current.initial + delta }, frameWidth), false);
  };
  const endResize = () => { if (drag.current) { drag.current = null; updateLayout(preferred.current); } };
  const keyResize = (event: KeyboardEvent<HTMLDivElement>, axis: keyof InboxLayout) => {
    const positive = axis === "split" ? event.key === "ArrowDown" : event.key === "ArrowRight";
    const negative = axis === "split" ? event.key === "ArrowUp" : event.key === "ArrowLeft";
    if (!positive && !negative && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const min = axis === "left" ? 180 : axis === "right" ? 220 : 20;
    const max = axis === "left" ? 480 : axis === "right" ? 520 : 80;
    const delta = (positive ? 1 : -1) * (axis === "right" ? -1 : 1) * (axis === "split" ? 5 : 16);
    const value = event.key === "Home" ? min : event.key === "End" ? max : sizes[axis] + delta;
    updateLayout(fitInboxLayout({ ...preferred.current, [axis]: value }, frameWidth));
  };
  const separator = (axis: keyof InboxLayout, label: string, position: string) => <div role="separator" tabIndex={0} aria-label={label}
    aria-orientation={axis === "split" ? "horizontal" : "vertical"} aria-valuemin={axis === "left" ? 180 : axis === "right" ? 220 : 20}
    aria-valuemax={Math.round(fitInboxLayout({ ...layout, [axis]: axis === "left" ? 480 : axis === "right" ? 520 : 80 }, frameWidth)[axis])}
    aria-valuenow={Math.round(sizes[axis])} aria-valuetext={`${Math.round(sizes[axis])} ${axis === "split" ? "percent" : "pixels"}`}
    title="Drag or use arrow keys to resize. Double-click to reset."
    onPointerDown={(e) => beginResize(e, axis)} onPointerMove={moveResize} onPointerUp={endResize} onPointerCancel={endResize} onKeyDown={(e) => keyResize(e, axis)}
    onDoubleClick={() => updateLayout({ ...preferred.current, [axis]: DEFAULT_INBOX_LAYOUT[axis] })}
    className={`hidden touch-none items-center justify-center bg-gray-50 text-gray-400 hover:bg-accent-soft hover:text-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent lg:flex ${axis === "split" ? "cursor-row-resize" : "cursor-col-resize"} ${position}`}>
      {axis === "split" ? <GripHorizontal className="h-2.5 w-5" aria-hidden /> : <GripVertical className="h-5 w-2.5" aria-hidden />}
  </div>;
  const router = useRouter();

  useLayoutEffect(() => {
    const measure = () => {
      if (!root.current) return;
      setFrameWidth(frame.current?.clientWidth ?? 0);
      setWide(window.matchMedia("(min-width: 1024px)").matches);
      const viewport = window.visualViewport;
      const bottom = viewport ? viewport.height + viewport.offsetTop : window.innerHeight;
      root.current.style.setProperty("--inbox-height", `${Math.max(0, bottom - root.current.getBoundingClientRect().top)}px`);
    };
    measure();
    const restore = requestAnimationFrame(() => { try { const saved = localStorage.getItem(INBOX_LAYOUT_KEY); if (saved) { const value = normalizeInboxLayout(JSON.parse(saved)); preferred.current = value; setLayout(value); } } catch { /* Use defaults for invalid or unavailable storage. */ } });
    const header = document.querySelector("body > header");
    const observer = new ResizeObserver(measure);
    if (header) observer.observe(header);
    if (frame.current) observer.observe(frame.current);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("scroll", measure);
    return () => { cancelAnimationFrame(restore); observer.disconnect(); window.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("scroll", measure); };
  }, []);

  useLayoutEffect(() => {
    const selected = root.current?.querySelector<HTMLElement>('[data-testid="conversation"][aria-current="page"]');
    const list = selected?.closest("ul");
    if (!selected || !list?.clientHeight) return;
    const item = selected.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    if (item.top < bounds.top) list.scrollTop += item.top - bounds.top - 4;
    else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom + 4;
  }, [activeId, pane, wide]);

  const backLabel = pane === "tasks" || pane === "updates" ? (activeId ? "Back to conversation" : "Back to conversations") : activeId ? "Back to inbox" : "Back to trips";
  return (
    <main ref={root} data-inbox-workspace data-testid="inbox-workspace" className="mx-auto flex w-full max-w-[2400px] shrink-0 flex-col px-3 py-3 sm:px-5" style={{ height: "var(--inbox-height, calc(100dvh - 7rem))" }}>
      <InboxRefresh />
      <div className="mb-3 flex shrink-0 items-center gap-3">
        <button type="button" aria-label={backLabel} title={backLabel} className="flex size-9 shrink-0 items-center justify-center rounded-full border border-gray-200 text-gray-700 hover:bg-white focus-visible:outline-2 focus-visible:outline-accent"
          onClick={() => { if (pane === "tasks" || pane === "updates") setPane("chat"); else router.push(activeId ? backHref : "/trips"); }}>
          <ArrowLeft className="size-4" aria-hidden />
        </button>
        <h1 className="text-2xl font-semibold text-gray-900">Inbox</h1>
        <button type="button" aria-label="Reset inbox layout" title="Reset pane sizes" onClick={() => updateLayout(DEFAULT_INBOX_LAYOUT)} className="ml-auto flex size-8 items-center justify-center rounded-lg text-gray-500 hover:bg-white"><RotateCcw className="size-3.5" aria-hidden /></button>
        {!!unread && <span className="text-xs text-gray-500">{unread} unread</span>}
        {guest && <span className="ml-auto truncate text-xs text-gray-500" data-testid="guest-inbox-note">Guest inbox on this device</span>}
      </div>
      <nav aria-label="Inbox sections" className="mb-3 flex shrink-0 gap-1 lg:hidden">
        {([ ["conversations", "Conversations"], ["chat", activeId ? "Messages" : "Dashboard"], ["tasks", "Tasks"], ["updates", "Updates"] ] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={pane === key} onClick={() => setPane(key)}
            className={`min-w-0 flex-1 rounded-lg px-1 py-2 text-xs font-medium disabled:opacity-35 ${pane === key ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-white"}`}>{label}</button>
        ))}
      </nav>
      <div ref={frame} style={{ "--inbox-columns": `${sizes.left}px 10px minmax(0,1fr) 10px ${sizes.right}px`, "--inbox-rows": `minmax(0,${sizes.split}fr) 10px minmax(0,${100 - sizes.split}fr)` } as CSSProperties}
        className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-gray-200 bg-white lg:grid-cols-[var(--inbox-columns)] lg:grid-rows-[var(--inbox-rows)]">
        <aside aria-label="Conversations" data-testid="conversation-sidebar" className={`${pane === "conversations" ? "flex" : "hidden"} min-h-0 min-w-0 flex-col lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:flex lg:border-r lg:border-gray-200`}>{sidebar}</aside>
        {separator("left", "Resize conversations", "lg:col-start-2 lg:row-span-3 lg:row-start-1")}
        <section aria-label="Selected conversation" data-testid="conversation-panel" className={`${pane === "chat" ? "flex" : "hidden"} min-h-0 min-w-0 flex-col overflow-hidden lg:col-start-3 lg:row-span-3 lg:row-start-1 lg:flex`}><InboxChatVisible value={wide || pane === "chat"}>{children}</InboxChatVisible></section>
        {separator("right", "Resize booking details", "lg:col-start-4 lg:row-span-3 lg:row-start-1")}
        <aside aria-label="Trip tasks" data-testid="inbox-tasks-panel" className={`${pane === "tasks" ? "flex" : "hidden"} min-h-0 min-w-0 flex-col lg:col-start-5 lg:row-start-1 lg:flex lg:border-b lg:border-l lg:border-gray-200`}>{tasks}</aside>
        {separator("split", "Resize tasks and updates", "lg:col-start-5 lg:row-start-2")}
        <aside aria-label="Trip updates" data-testid="inbox-updates-panel" className={`${pane === "updates" ? "flex" : "hidden"} min-h-0 min-w-0 flex-col lg:col-start-5 lg:row-start-3 lg:flex lg:border-l lg:border-gray-200`}>{updates}</aside>
      </div>
    </main>
  );
}
