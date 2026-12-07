// Calendar reminder dates (step 4 of docs/moonyou-golden-path-lean.md).
// Google sync used toISOString() (UTC), which put every event one day early
// in UTC+ time zones such as Asia/Taipei. Both exporters now take their dates
// from getReminderDates in src/cycle.js, as local calendar dates.
// Run in three time zones with `npm run test:tz`; results must be identical.
import { describe, test, expect, vi, afterEach } from "vitest";
import { getReminderDates } from "./cycle";
import { buildReminderEvents, nextDate, downloadICS } from "./googleCalendar";

const t = (k) => k;

describe("getReminderDates", () => {
  test("start 2026-12-07, 28 days: fertile = cycle day 9, fasting = day 6, period warning = 2 days before next cycle", () => {
    const r = getReminderDates({ periodStart: "2026-12-07", cycleLen: 28, numCycles: 2 });
    expect(r).toEqual([
      { fertile: "2026-12-15", fasting: "2026-12-12", periodWarn: "2027-01-02" },
      { fertile: "2027-01-12", fasting: "2027-01-09", periodWarn: "2027-01-30" },
    ]);
  });

  test("string and Date period starts give the same dates", () => {
    const a = getReminderDates({ periodStart: "2026-12-07", cycleLen: 30, numCycles: 6 });
    const b = getReminderDates({ periodStart: new Date(2026, 11, 7, 15, 30), cycleLen: 30, numCycles: 6 });
    expect(b).toEqual(a);
  });

  test("a full year across DST changes stays on exact local dates", () => {
    const r = getReminderDates({ periodStart: "2026-01-01", cycleLen: 28, numCycles: 13 });
    expect(r[2]).toEqual({ fertile: "2026-03-06", fasting: "2026-03-03", periodWarn: "2026-03-24" });
    expect(r[10]).toEqual({ fertile: "2026-10-16", fasting: "2026-10-13", periodWarn: "2026-11-03" });
  });

  test("invalid start gives no reminders; invalid cycleLen is treated as 28", () => {
    expect(getReminderDates({ periodStart: "2026-13-45", cycleLen: 28, numCycles: 3 })).toEqual([]);
    expect(getReminderDates({ periodStart: "2026-12-07", cycleLen: 0, numCycles: 1 }))
      .toEqual(getReminderDates({ periodStart: "2026-12-07", cycleLen: 28, numCycles: 1 }));
  });
});

describe("Google Calendar events", () => {
  test("event dates come from getReminderDates (not a day early)", () => {
    const ev = buildReminderEvents({ periodStart: "2026-12-07", cycleLen: 28, numCycles: 1, t });
    expect(ev.map((e) => [e.date, e.summary, e.colorId])).toEqual([
      ["2026-12-15", "event.fertile", "11"],
      ["2026-12-12", "event.fasting", "5"],
      ["2027-01-02", "event.period", "6"],
    ]);
  });

  test("all-day end date is the next day (Google's end is exclusive)", () => {
    expect(nextDate("2026-12-15")).toBe("2026-12-16");
    expect(nextDate("2026-12-31")).toBe("2027-01-01");
    expect(nextDate("2026-03-07")).toBe("2026-03-08");
    expect(nextDate("2026-03-08")).toBe("2026-03-09");
  });
});

describe(".ics download", () => {
  afterEach(() => vi.restoreAllMocks());

  async function icsText(opts) {
    let blob;
    URL.createObjectURL = vi.fn((b) => { blob = b; return "blob:x"; });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadICS({ ...opts, t });
    return await blob.text();
  }

  test("the .ics file and the Google path use the same dates", async () => {
    const opts = { periodStart: "2026-12-07", cycleLen: 28, numCycles: 6 };
    const text = await icsText(opts);
    const starts = [...text.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map((m) => m[1]);
    const ends = [...text.matchAll(/DTEND;VALUE=DATE:(\d{8})/g)].map((m) => m[1]);
    const google = buildReminderEvents({ ...opts, t }).map((e) => e.date);
    expect(starts).toEqual(google.map((d) => d.replaceAll("-", "")));
    expect(ends).toEqual(google.map((d) => nextDate(d).replaceAll("-", "")));
    expect(starts.slice(0, 3)).toEqual(["20261215", "20261212", "20270102"]);
  });
});
