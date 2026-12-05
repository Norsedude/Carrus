"use client";

import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useId, useRef, useState, useSyncExternalStore } from "react";
import { btnPrimary, inputCls } from "@/components/ui";

type End = "pickup" | "return";
const labels = { pickup: "Pickup", return: "Return" };
const tripDescriptions = { pickup: "Pickup", return: "Return", both: "Pickup and return", during: "During your trip" };
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const timezone = { timeZone: "UTC" } as const;
const dayLabel = new Intl.DateTimeFormat("en-US", { ...timezone, weekday: "short", month: "short", day: "numeric" });
const fullDay = new Intl.DateTimeFormat("en-US", { ...timezone, dateStyle: "full" });
const monthLabel = new Intl.DateTimeFormat("en-US", { ...timezone, month: "long", year: "numeric" });
const timeLabel = new Intl.DateTimeFormat("en-US", { ...timezone, hour: "numeric", minute: "2-digit" });
const clock = (value: string) => timeLabel.format(new Date(`2000-01-01T${value}:00Z`));
const times = Array.from({ length: 96 }, (_, index) =>
  `${String(Math.floor(index / 4)).padStart(2, "0")}:${String(index % 4 * 15).padStart(2, "0")}`,
);
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const isoDay = (date: Date) => date.toISOString().slice(0, 10);
function nextDay(day: string) {
  const date = asDate(day);
  date.setUTCDate(date.getUTCDate() + 1);
  return isoDay(date);
}

function localValue(value = "") {
  return /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) && Number.isFinite(asDate(value.slice(0, 10)).getTime())
    ? value
    : "";
}

const subscribe = () => () => {};
const separator = <span aria-hidden className="hidden h-10 w-px bg-gray-200 lg:block" />;
const arrow = "grid size-10 place-items-center rounded-lg border border-gray-300 text-gray-900 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-35";

export function SearchDateFields({ pickup, returnDate, today, invalid }: {
  pickup?: string;
  returnDate?: string;
  today: string;
  invalid: Partial<Record<End, boolean>>;
}) {
  // The server-rendered form remains usable with JavaScript disabled.
  const interactive = useSyncExternalStore(subscribe, () => true, () => false);
  const [dates, setDates] = useState({ pickup: localValue(pickup), return: localValue(returnDate) });
  const [draft, setDraft] = useState(dates);
  const [editing, setEditing] = useState<End>("pickup");
  const [day, setDay] = useState("");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [time, setTime] = useState("10:00");
  const [customTime, setCustomTime] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const pickupDay = draft.pickup.slice(0, 10);
  const minimum = editing === "return" && pickupDay > today ? pickupDay : today;
  const first = asDate(`${month}-01`);
  const monthOffset = (offset: number) => {
    const date = new Date(first);
    date.setUTCMonth(date.getUTCMonth() + offset);
    return isoDay(date).slice(0, 7);
  };
  const days = asDate(`${monthOffset(1)}-01`);
  days.setUTCDate(0);
  const candidate = day && time ? `${day}T${time}` : "";
  const tooEarly = editing === "return" && Boolean(draft.pickup && candidate && candidate <= draft.pickup);
  const rangeStart = editing === "return" ? pickupDay : day;
  const rangeEnd = editing === "return" ? day : draft.return.slice(0, 10);
  const showRange = Boolean(rangeStart && rangeEnd && rangeStart <= rangeEnd);

  function edit(end: End, values: typeof dates, visibleMonth?: string) {
    const current = values[end];
    const start = values.pickup.slice(0, 10);
    const earliest = end === "return" && start > today ? start : today;
    const currentDay = current.slice(0, 10);
    const selected = currentDay >= earliest ? currentDay : earliest;
    const selectedTime = current.slice(11) || "10:00";
    setDraft(values);
    setEditing(end);
    setDay(selected);
    setMonth(visibleMonth ?? selected.slice(0, 7));
    setTime(selectedTime);
    setCustomTime(!times.includes(selectedTime));
  }

  function open(end: End) {
    edit(end, dates);
    dialog.current?.showModal();
  }

  function apply() {
    if (!candidate || tooEarly) return;
    if (editing === "pickup") {
      const returnDate = draft.return > candidate ? draft.return : `${nextDay(day)}T${draft.return.slice(11) || time}`;
      edit("return", { pickup: candidate, return: returnDate }, day.slice(0, 7));
      return;
    }
    setDates({ ...draft, return: candidate });
    dialog.current?.close();
  }

  const renderField = (end: End) => {
    const value = dates[end];
    const errorId = invalid[end] ? `sf-${end}-error` : undefined;
    if (!interactive) {
      return (
        <label className="min-w-0 flex-1 rounded-xl px-4 py-3 text-xs font-medium text-gray-500">
          {labels[end]}
          <input type="datetime-local" name={end} defaultValue={value} required aria-invalid={invalid[end] || undefined}
            aria-describedby={errorId} className="block w-full bg-transparent text-base text-gray-900 [color-scheme:inherit]" />
        </label>
      );
    }
    return (
      <div className="min-w-0 flex-1">
        <input type="hidden" name={end} value={value} />
        <button type="button" aria-haspopup="dialog" aria-label={labels[end]} aria-describedby={errorId}
          onClick={() => open(end)}
          className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-accent ${invalid[end] ? "bg-red-50" : ""}`}>
          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-gray-300 text-gray-700">
            <CalendarDays aria-hidden className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-gray-500">{labels[end]}</span>
            <span aria-live="polite" className="block text-sm font-medium text-gray-900">
              {value ? (
                <>{dayLabel.format(asDate(value.slice(0, 10)))}{" "}<span className="whitespace-nowrap">· {clock(value.slice(11))}</span></>
              ) : "Choose date and time"}
            </span>
          </span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-gray-500" />
        </button>
      </div>
    );
  };

  return (
    <>
      {renderField("pickup")}
      {separator}
      {renderField("return")}
      {interactive && (
        <dialog ref={dialog} aria-labelledby={titleId}
          className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl border border-gray-300 bg-white p-4 text-gray-900 shadow-xl backdrop:bg-black/55 sm:p-5"
          onClick={(event) => {
            if (event.target !== event.currentTarget) return;
            const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
            if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.current?.close();
          }}>
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 id={titleId} className="text-xl" aria-live="polite">{labels[editing]} date and time</h2>
              <button type="button" className={arrow} aria-label="Close date picker" onClick={() => dialog.current?.close()}>
                <X aria-hidden className="size-4" />
              </button>
            </div>
            {editing === "return" && draft.pickup && (
              <dl className="grid grid-cols-2 gap-3 rounded-xl border hairline bg-gray-50 px-3 py-2.5 text-sm">
                <div>
                  <dt className="text-xs font-medium text-gray-600">
                    <button type="button" className="underline underline-offset-2 hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
                      aria-label="Edit pickup" onClick={() => edit("pickup", { ...draft, return: tooEarly ? draft.return : candidate || draft.return })}>
                      Pickup
                    </button>
                  </dt>
                  <dd className="font-semibold">{dayLabel.format(asDate(pickupDay))}</dd>
                  <dd className="text-gray-700">{clock(draft.pickup.slice(11))}</dd>
                </div>
                <div aria-live="polite">
                  <dt className="text-xs font-medium text-gray-600">Return</dt>
                  <dd className="font-semibold">{dayLabel.format(asDate(day))}</dd>
                  {time && <dd className="text-gray-700">{clock(time)}</dd>}
                </div>
              </dl>
            )}
            <div className="flex items-center justify-between">
              <button type="button" aria-label="Previous month" disabled={month <= minimum.slice(0, 7)}
                className={arrow} onClick={() => setMonth(monthOffset(-1))}><ChevronLeft aria-hidden className="size-4" /></button>
              <p className="text-sm font-semibold" aria-live="polite">{monthLabel.format(first)}</p>
              <button type="button" aria-label="Next month" className={arrow}
                onClick={() => setMonth(monthOffset(1))}><ChevronRight aria-hidden className="size-4" /></button>
            </div>
            <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
              {Object.entries(tripDescriptions).map(([role, description]) => (
                <span key={role} id={`${titleId}-${role}`} hidden>{description}</span>
              ))}
              {weekdays.map((weekday) => <span key={weekday} className="text-xs text-gray-500">{weekday}</span>)}
              {Array.from({ length: first.getUTCDay() }, (_, index) => <span key={`blank-${index}`} aria-hidden />)}
              {Array.from({ length: days.getUTCDate() }, (_, index) => {
                const date = `${month}-${String(index + 1).padStart(2, "0")}`;
                const isPickup = Boolean(rangeStart && date === rangeStart);
                const isReturn = Boolean(rangeEnd && date === rangeEnd && showRange);
                const inTrip = showRange && date > rangeStart && date < rangeEnd;
                const tripRole = isPickup && isReturn ? "both" : isPickup ? "pickup" : isReturn ? "return" : inTrip ? "during" : undefined;
                const dateStyle = date === day
                  ? "rounded-lg bg-accent font-semibold text-accent-contrast"
                  : isPickup || isReturn
                    ? "rounded-lg bg-accent-soft font-semibold text-accent ring-1 ring-inset ring-accent"
                    : inTrip ? "bg-accent-soft text-gray-900 hover:bg-gray-100" : "rounded-lg hover:bg-gray-100";
                return (
                  <button key={date} type="button" aria-label={fullDay.format(asDate(date))}
                    aria-describedby={tripRole ? `${titleId}-${tripRole}` : undefined}
                    aria-pressed={date === day} aria-current={date === today ? "date" : undefined}
                    disabled={date < minimum} onClick={() => setDay(date)}
                    className={`relative min-h-10 tabular-nums focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-35 ${dateStyle}`}>
                    {index + 1}
                  </button>
                );
              })}
            </div>
            <div>
              <label className="block text-sm font-medium" htmlFor={`${titleId}-time`}>{labels[editing]} time</label>
              <select id={`${titleId}-time`} className={`${inputCls} mt-1`} value={customTime ? "custom" : time} onChange={(event) => {
                const value = event.target.value;
                setCustomTime(value === "custom");
                if (value !== "custom") setTime(value);
              }}>
                {times.map((value) => <option key={value} value={value}>{clock(value)}</option>)}
                <option value="custom">Enter a custom time</option>
              </select>
            </div>
            {customTime && (
              <label className="block text-sm font-medium">
                Exact time
                <input type="time" step={60} value={time} className={`${inputCls} mt-1`} onChange={(event) => setTime(event.target.value)} />
              </label>
            )}
            {tooEarly && <p role="status" className="text-sm text-red-700">Return must be after pickup.</p>}
            <button type="button" className={`${btnPrimary} w-full`} disabled={!candidate || tooEarly} onClick={apply}>
              {editing === "pickup" ? "Choose return" : "Apply"}
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
