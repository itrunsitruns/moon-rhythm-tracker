// Daily tarot (step 5 of docs/moonyou-golden-path-lean.md).
// The draw algorithm must not change: every user's card would change with it.
import { describe, test, expect, vi, afterEach } from "vitest";
import { getDailyDraw, getPersonalSeed, MAJOR_ARCANA } from "./tarot";

const day = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

// [dayKey, idx, reversed], produced by src/tarot.js as of commit b0d4849.
const KNOWN_DRAWS = [["2026-12-7", 4, true], ["2026-12-7", 1, false], ["2027-1-1", 19, false]];

describe("getDailyDraw", () => {
  test("same date + same seed → same card and orientation, 100 times", () => {
    const first = getDailyDraw(day(2026, 12, 7), "seed-a");
    for (let i = 0; i < 100; i++) {
      const again = getDailyDraw(day(2026, 12, 7, i % 24, i % 60), "seed-a");
      expect(again.idx).toBe(first.idx);
      expect(again.reversed).toBe(first.reversed);
    }
  });

  test("same seed over 30 days → at least 10 different cards", () => {
    const seen = new Set();
    for (let i = 0; i < 30; i++) seen.add(getDailyDraw(day(2026, 12, 1 + i), "seed-a").idx);
    expect(seen.size).toBeGreaterThanOrEqual(10);
  });

  test("20 different seeds on one day → at least 2 different results", () => {
    const seen = new Set();
    for (let i = 0; i < 20; i++) {
      const d = getDailyDraw(day(2026, 12, 7), `seed-${i}`);
      seen.add(`${d.idx}/${d.reversed}`);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });

  test("idx always 0–21; the deck has 22 cards", () => {
    expect(MAJOR_ARCANA.length).toBe(22);
    for (let i = 0; i < 400; i++) {
      const d = getDailyDraw(day(2026, 1, 1 + i), `s${i % 7}`);
      expect(d.idx).toBeGreaterThanOrEqual(0);
      expect(d.idx).toBeLessThanOrEqual(21);
      expect(d.card).toBe(MAJOR_ARCANA[d.idx]);
    }
  });

  test("dayKey changes between 2026-12-07 23:59 and 2026-12-08 00:00", () => {
    const a = getDailyDraw(day(2026, 12, 7, 23, 59), "seed-a").dayKey;
    const b = getDailyDraw(day(2026, 12, 8, 0, 0), "seed-a").dayKey;
    expect(a).not.toBe(b);
  });

  test("the algorithm is unchanged (fixed known draws)", () => {
    // Recorded from the code at b0d4849; if these change, every user's card changes.
    const got = [
      getDailyDraw(day(2026, 12, 7), ""),
      getDailyDraw(day(2026, 12, 7), "seed-a"),
      getDailyDraw(day(2027, 1, 1), "anon"),
    ].map((d) => [d.dayKey, d.idx, d.reversed]);
    expect(got).toEqual(KNOWN_DRAWS);
  });
});

describe("getPersonalSeed", () => {
  afterEach(() => vi.restoreAllMocks());

  test("creates a seed once, then keeps returning it", () => {
    localStorage.removeItem("moon-tarotSeed");
    const s = getPersonalSeed();
    expect(s).toBeTruthy();
    expect(getPersonalSeed()).toBe(s);
  });

  test("returns \"anon\" without throwing when localStorage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(() => getPersonalSeed()).not.toThrow();
    expect(getPersonalSeed()).toBe("anon");
  });
});
