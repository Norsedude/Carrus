import { utcToZonedLocal, zonedLocalToUtc } from "@/lib/time";

// Availability calendar model: one entry per local day for whole months.
export type DayStatus = "available" | "booked" | "unavailable" | "past";
export type CalendarDay = { date: string; day: number; status: DayStatus };
export type CalendarMonth = { label: string; leadingBlanks: number; days: CalendarDay[] };
type Range = { start: Date; end: Date };

const overlaps = (a: Range, b: Range) => a.start < b.end && b.start < a.end;

function nextDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
}

export function buildCalendar(input: { from: Date; months: number; timeZone: string; now: Date; windows: Range[]; busy: Range[] }): CalendarMonth[] {
  const startLocal = utcToZonedLocal(input.from, input.timeZone).slice(0, 7); // YYYY-MM
  const today = utcToZonedLocal(input.now, input.timeZone).slice(0, 10);
  const months: CalendarMonth[] = [];
  let [year, month] = startLocal.split("-").map(Number);
  for (let i = 0; i < input.months; i++) {
    const first = `${year}-${String(month).padStart(2, "0")}-01`;
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const days: CalendarDay[] = [];
    let date = first;
    for (let d = 1; d <= daysInMonth; d++) {
      const range = { start: zonedLocalToUtc(`${date}T00:00`, input.timeZone)!, end: zonedLocalToUtc(`${nextDate(date)}T00:00`, input.timeZone)! };
      let status: DayStatus = "unavailable";
      if (date < today) status = "past";
      else if (input.busy.some((b) => overlaps(b, range))) status = "booked";
      else if (input.windows.some((w) => overlaps(w, range))) status = "available";
      days.push({ date, day: d, status });
      date = nextDate(date);
    }
    months.push({
      label: new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
      leadingBlanks: new Date(Date.UTC(year, month - 1, 1)).getUTCDay(),
      days,
    });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Which two months a date-picking calendar shows, and how far it can page.
 * Starts at `cal` (YYYY-MM, this month up to a year ahead) when given, else at
 * the trip's pickup, else today. `earliest` is the first pickup time that can
 * still be booked: the next full hour, as local "YYYY-MM-DDTHH:MM".
 */
export function calendarWindow(input: { timeZone: string; now: Date; tripStart?: Date | null; cal?: string }): {
  from: Date;
  prevMonth: string | null;
  nextMonth: string | null;
  earliest: string;
} {
  const { timeZone, now } = input;
  const todayMonth = utcToZonedLocal(now, timeZone).slice(0, 7);
  const lastMonth = utcToZonedLocal(new Date(now.getTime() + 365 * 86_400_000), timeZone).slice(0, 7);
  const cal = input.cal && MONTH.test(input.cal) && input.cal >= todayMonth && input.cal <= lastMonth ? input.cal : null;
  const from = cal ? (zonedLocalToUtc(`${cal}-01T12:00`, timeZone) ?? now) : input.tripStart && input.tripStart > now ? input.tripStart : now;
  const shown = utcToZonedLocal(from, timeZone).slice(0, 7);
  const nextHour = new Date(Math.ceil((now.getTime() + 60_000) / 3_600_000) * 3_600_000);
  return {
    from,
    prevMonth: shown > todayMonth ? shiftMonth(shown, -1) : null,
    nextMonth: shown < lastMonth ? shiftMonth(shown, 1) : null,
    earliest: utcToZonedLocal(nextHour, timeZone).slice(0, 16),
  };
}

/** Every day from today on is open (sources with no inventory of their own, such as Carrus Fleet). */
export function openCalendar(input: { from: Date; timeZone: string; now: Date; months?: number }): CalendarMonth[] {
  const far = new Date(input.now.getTime() + 400 * 86_400_000);
  return buildCalendar({ from: input.from, months: input.months ?? 2, timeZone: input.timeZone, now: input.now, windows: [{ start: input.now, end: far }], busy: [] });
}
