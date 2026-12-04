import { describe, expect, it } from "vitest";
import { timeOfDay, zonedLocalToUtc } from "@/lib/time";
import { calendarWindow, openCalendar } from "@/server/vehicles/calendar";

const TZ = "America/Los_Angeles";
// 2026-12-02 15:20 in San Jose.
const NOW = zonedLocalToUtc("2026-12-02T15:20", TZ)!;

describe("calendarWindow", () => {
  it("starts at today without a trip, and cannot page before this month", () => {
    const w = calendarWindow({ timeZone: TZ, now: NOW });
    expect(w.prevMonth).toBeNull();
    expect(w.nextMonth).toBe("2027-01");
    // Next full hour after now, local time.
    expect(w.earliest).toBe("2026-12-02T16:00");
  });

  it("starts at the trip's month", () => {
    const w = calendarWindow({ timeZone: TZ, now: NOW, tripStart: zonedLocalToUtc("2027-03-10T10:00", TZ) });
    expect(w.prevMonth).toBe("2027-02");
    expect(w.nextMonth).toBe("2027-04");
  });

  it("follows a paged month within a year, and ignores bad or out-of-range ones", () => {
    expect(calendarWindow({ timeZone: TZ, now: NOW, cal: "2027-05" }).prevMonth).toBe("2027-04");
    for (const cal of ["2026-11", "2028-06", "2027-13", "abc", "2027-5"]) {
      expect(calendarWindow({ timeZone: TZ, now: NOW, cal }).prevMonth).toBeNull();
    }
    // The last month offered has no "later" arrow.
    expect(calendarWindow({ timeZone: TZ, now: NOW, cal: "2027-12" }).nextMonth).toBeNull();
  });
});

describe("openCalendar", () => {
  it("marks past days past and every other day available", () => {
    const [dec] = openCalendar({ from: NOW, timeZone: TZ, now: NOW });
    expect(dec.label).toBe("December 2026");
    expect(dec.days.find((d) => d.date === "2026-12-01")?.status).toBe("past");
    expect(dec.days.filter((d) => d.date >= "2026-12-02").every((d) => d.status === "available")).toBe(true);
  });
});

describe("timeOfDay", () => {
  it("reads the time from a local date-time, with a fallback", () => {
    expect(timeOfDay("2026-12-10T14:30")).toBe("14:30");
    expect(timeOfDay("")).toBe("10:00");
    expect(timeOfDay("2026-12-10", "09:00")).toBe("09:00");
  });
});
