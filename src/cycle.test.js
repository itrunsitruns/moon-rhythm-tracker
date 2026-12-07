// Pins down the CURRENT behaviour of src/cycle.js (step 3 of
// docs/moonyou-golden-path-lean.md). Nothing here changes the logic.
// Tests whose name says 「已決定」 pin product decisions (Φiaööna,
// 2026-12-07). To change one, change the code and the test together and
// record why.
//
// Run in three time zones with `npm run test:tz`; results must be identical.
import { describe, test, expect } from "vitest";
import {
  addDays, daysBetween, isoDate, parseLocal,
  getPhase, getCycleDay, getCycleStart, getFertilityLevel,
  normalizeCycleLen, isValidDateString, getOvulationDay, isInFertileWindow,
} from "./cycle";

const START = parseLocal("2026-01-01");
const dayN = (n) => addDays(START, n - 1); // date of cycle day n in the first cycle

function phasesFor(cycleLen) {
  const out = {};
  for (let d = 1; d <= cycleLen; d++) {
    out[d] = {
      phase: getPhase(dayN(d), START, cycleLen),
      fert: getFertilityLevel(dayN(d), START, cycleLen),
    };
  }
  return out;
}

describe("28-day cycle", () => {
  const p = phasesFor(28);
  test("days 1–5 menstrual, fertility low", () => {
    for (let d = 1; d <= 5; d++) expect(p[d]).toEqual({ phase: "menstrual", fert: "low" });
  });
  test("days 6–8 follicular_gold, fertility low", () => {
    for (let d = 6; d <= 8; d++) expect(p[d]).toEqual({ phase: "follicular_gold", fert: "low" });
  });
  test("days 9–15 ovulation, fertility high (window = ovulation day 14, −5 … +1)", () => {
    for (let d = 9; d <= 15; d++) expect(p[d]).toEqual({ phase: "ovulation", fert: "high" });
  });
  test("days 16–28 luteal, fertility low", () => {
    for (let d = 16; d <= 28; d++) expect(p[d]).toEqual({ phase: "luteal", fert: "low" });
  });
  test("day 29 (2026-01-29) wraps to day 1 of the next cycle", () => {
    const d = parseLocal("2026-01-29");
    expect(getCycleDay(d, START, 28)).toBe(1);
    expect(getPhase(d, START, 28)).toBe("menstrual");
    expect(isoDate(getCycleStart(d, START, 28))).toBe("2026-01-29");
  });
  test("getCycleStart inside the first cycle is the period start", () => {
    expect(isoDate(getCycleStart(dayN(20), START, 28))).toBe("2026-01-01");
  });
});

describe("dates before the period start", () => {
  const before = parseLocal("2025-12-31");
  test("phase safe, fertility none, cycle day null", () => {
    expect(getPhase(before, START, 28)).toBe("safe");
    expect(getFertilityLevel(before, START, 28)).toBe("none");
    expect(getCycleDay(before, START, 28)).toBeNull();
  });
  test("getCycleStart falls back to the period start", () => {
    expect(isoDate(getCycleStart(before, START, 28))).toBe("2026-01-01");
  });
});

describe("40-day cycle", () => {
  const p = phasesFor(40);
  test("ovulation day 26, fertile window days 21–27", () => {
    for (let d = 1; d <= 40; d++) {
      expect(p[d].fert).toBe(d >= 21 && d <= 27 ? "high" : "low");
    }
    for (let d = 21; d <= 27; d++) expect(p[d].phase).toBe("ovulation");
  });
  test("days 6–10 follicular_gold, 11–20 follicular_late, 28–40 luteal", () => {
    for (let d = 6; d <= 10; d++) expect(p[d].phase).toBe("follicular_gold");
    for (let d = 11; d <= 20; d++) expect(p[d].phase).toBe("follicular_late");
    for (let d = 28; d <= 40; d++) expect(p[d].phase).toBe("luteal");
  });
});

describe("21-day cycle (shortest)", () => {
  const p = phasesFor(21);
  test("ovulation day 7, fertile window days 2–8", () => {
    for (let d = 1; d <= 21; d++) {
      expect(p[d].fert).toBe(d >= 2 && d <= 8 ? "high" : "low");
    }
  });
  // 已決定 2026-12-07: short cycles can conceive at the end of a period, so the
  // phase stays "menstrual" and fertility is still shown as high.
  test("已決定：days 2–5 are menstrual by phase AND fertility high", () => {
    for (let d = 2; d <= 5; d++) expect(p[d]).toEqual({ phase: "menstrual", fert: "high" });
  });
  test("已決定：the same overlap for 22, 23, 24 days; none from 25 up", () => {
    const overlap = (len) => {
      const q = phasesFor(len);
      return Object.keys(q).map(Number)
        .filter((d) => q[d].phase === "menstrual" && q[d].fert === "high");
    };
    expect(overlap(22)).toEqual([3, 4, 5]);
    expect(overlap(23)).toEqual([4, 5]);
    expect(overlap(24)).toEqual([5]);
    for (let len = 25; len <= 40; len++) expect(overlap(len)).toEqual([]);
  });
});

describe("every cycle length 21–40", () => {
  test("ovulation day = cycleLen − 14 and the fertile window is 7 days", () => {
    for (let len = 21; len <= 40; len++) {
      const high = [];
      for (let d = 1; d <= len; d++) {
        if (getFertilityLevel(dayN(d), START, len) === "high") high.push(d);
      }
      const ov = len - 14;
      expect(high.length).toBe(7);
      expect(high[0]).toBe(ov - 5);
      expect(high[high.length - 1]).toBe(ov + 1);
    }
  });
});

describe("getOvulationDay / isInFertileWindow (the one definition)", () => {
  test("agree with getFertilityLevel for every cycle length and day", () => {
    for (let len = 21; len <= 40; len++) {
      expect(getOvulationDay(len)).toBe(len - 14);
      for (let d = 1; d <= len; d++) {
        expect(isInFertileWindow(d, len)).toBe(getFertilityLevel(dayN(d), START, len) === "high");
      }
    }
  });
  test("invalid cycleLen uses the normalised length", () => {
    expect(getOvulationDay(0)).toBe(14);
    expect(getOvulationDay(99)).toBe(26);
  });
});

describe("time of day", () => {
  test("00:00, 12:00 and 23:59 of the same day give the same cycle day", () => {
    for (const len of [21, 28, 40]) {
      for (let n = 0; n < 90; n++) {
        const base = addDays(START, n);
        const at = (h, m) => { const x = new Date(base); x.setHours(h, m, 0, 0); return x; };
        const want = getCycleDay(at(0, 0), START, len);
        expect(getCycleDay(at(12, 0), START, len)).toBe(want);
        expect(getCycleDay(at(23, 59), START, len)).toBe(want);
      }
    }
  });
});

describe("time zones", () => {
  // These values must be the same whatever TZ the tests run in
  // (`npm run test:tz` runs Asia/Taipei, America/Los_Angeles, UTC).
  test("a full year of 28-day cycle days and dates", () => {
    const days = [];
    for (let n = 0; n < 365; n++) days.push(getCycleDay(addDays(START, n), START, 28));
    expect(days.slice(0, 30)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
      21, 22, 23, 24, 25, 26, 27, 28, 1, 2,
    ]);
    days.forEach((d, n) => expect(d).toBe((n % 28) + 1));
    expect(isoDate(getCycleStart(parseLocal("2026-12-07"), START, 28))).toBe("2026-12-03") // 2026-01-01 + 12 × 28 days;
  });
  test("addDays + isoDate stays continuous across DST changes", () => {
    for (const from of ["2026-03-01", "2026-10-25"]) {
      let d = parseLocal(from);
      for (let i = 0; i < 14; i++) {
        const next = addDays(d, 1);
        expect(daysBetween(d, next)).toBe(1);
        expect(isoDate(parseLocal(isoDate(next)))).toBe(isoDate(next));
        d = next;
      }
    }
    expect(isoDate(addDays(parseLocal("2026-03-07"), 2))).toBe("2026-03-09");
    expect(isoDate(addDays(parseLocal("2026-10-31"), 2))).toBe("2026-11-02");
  });
});

describe("edge inputs — 已決定 2026-12-07", () => {
  const d4 = dayN(4);
  test("normalizeCycleLen: 21–40 kept, out of range clamped, invalid → 28", () => {
    for (let len = 21; len <= 40; len++) expect(normalizeCycleLen(len)).toBe(len);
    expect(normalizeCycleLen(5)).toBe(21);
    expect(normalizeCycleLen(20)).toBe(21);
    expect(normalizeCycleLen(41)).toBe(40);
    expect(normalizeCycleLen(365)).toBe(40);
    expect(normalizeCycleLen(28.6)).toBe(29);
    for (const bad of [0, -5, NaN, Infinity, -Infinity, "28", "abc", null, undefined, {}]) {
      expect(normalizeCycleLen(bad)).toBe(28);
    }
  });
  test("core functions never return NaN or an Invalid Date for any cycleLen", () => {
    for (const bad of [0, -5, NaN, "28", null, undefined, 5, 99]) {
      const len = normalizeCycleLen(bad);
      expect(getPhase(d4, START, bad)).toBe(getPhase(d4, START, len));
      expect(getCycleDay(d4, START, bad)).toBe(getCycleDay(d4, START, len));
      expect(getFertilityLevel(d4, START, bad)).toBe(getFertilityLevel(d4, START, len));
      expect(Number.isNaN(getCycleStart(d4, START, bad).getTime())).toBe(false);
    }
    expect(getCycleDay(d4, START, 0)).toBe(4);
    expect(getPhase(d4, START, 0)).toBe("menstrual");
  });
  test("isValidDateString: only real YYYY-MM-DD dates", () => {
    for (const ok of ["2026-01-01", "2026-12-31", "2028-02-29"]) expect(isValidDateString(ok)).toBe(true);
    for (const bad of ["2026-13-45", "2026-02-30", "2027-02-29", "2026-00-10", "2026-1-1",
                       "", "abc", null, undefined, 20260101]) {
      expect(isValidDateString(bad)).toBe(false);
    }
  });
  test("parseLocal: an invalid date gives an Invalid Date, never a rolled-over one", () => {
    expect(isoDate(parseLocal("2026-12-07"))).toBe("2026-12-07");
    expect(Number.isNaN(parseLocal("2026-13-45").getTime())).toBe(true);
    expect(Number.isNaN(parseLocal("2026-02-30").getTime())).toBe(true);
  });
});
