// Date and cycle calculations, moved verbatim from src/MoonRhythm.jsx.
// Pure functions: no React, no i18n, no localStorage.

// Cycle length is always 21–40 days. Decided 2026-12-07: anything else is
// clamped into that range; values that are not a positive number
// (0, NaN, negative, strings, null) fall back to the default 28.
const CYCLE_MIN = 21, CYCLE_MAX = 40, CYCLE_DEFAULT = 28;
function normalizeCycleLen(v) {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return CYCLE_DEFAULT;
  return Math.min(CYCLE_MAX, Math.max(CYCLE_MIN, Math.round(v)));
}

// A real calendar date written as YYYY-MM-DD. Decided 2026-12-07: anything
// else (e.g. "2026-13-45") counts as "no period start set".
function isValidDateString(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const x = new Date(y, m - 1, d);
  return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d;
}

function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate() + n); return d; }
// Whole calendar days from a to b. Both are snapped to local midnight first;
// rounding raw milliseconds made every afternoon count as the next day.
function dayStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function daysBetween(a, b) { return Math.round((dayStart(b) - dayStart(a)) / 86400000); }
function fmt(d) { return `${d.getMonth() + 1}/${d.getDate()}`; }
function isoDate(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function parseLocal(s) {
  if (!isValidDateString(s)) return new Date(NaN); // never roll "2026-13-45" over into 2027
  const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d);
}

// The one definition of the estimated ovulation day and fertile window
// (calendar method): ovulation on cycle day cycleLen − 14; window from
// 5 days before to 1 day after it (7 days).
function getOvulationDay(cycleLen) {
  return normalizeCycleLen(cycleLen) - 14;
}
function isInFertileWindow(day, cycleLen) {
  const ovDay = getOvulationDay(cycleLen);
  return day >= ovDay - 5 && day <= ovDay + 1;
}

function getPhase(date, periodStart, cycleLen) {
  cycleLen = normalizeCycleLen(cycleLen);
  const start = new Date(periodStart);
  const diff = daysBetween(start, date);
  if (diff < 0) return "safe";
  const day = (diff % cycleLen) + 1;
  const ovDay = cycleLen - 14;
  if (day <= 5) return "menstrual";
  if (day >= ovDay - 5 && day <= ovDay + 1) return "ovulation";
  if (day <= 10) return "follicular_gold";
  if (day < ovDay - 5) return "follicular_late";
  if (day > ovDay + 1) return "luteal";
  return "safe";
}

function getCycleDay(date, periodStart, cycleLen) {
  cycleLen = normalizeCycleLen(cycleLen);
  const start = new Date(periodStart);
  const diff = daysBetween(start, date);
  if (diff < 0) return null;
  return (diff % cycleLen) + 1;
}

// Start date of the cycle that contains `date` (falls back to periodStart before tracking began)
function getCycleStart(date, periodStart, cycleLen) {
  cycleLen = normalizeCycleLen(cycleLen);
  const start = new Date(periodStart);
  const diff = daysBetween(start, date);
  if (diff < 0) return start;
  return addDays(start, Math.floor(diff / cycleLen) * cycleLen);
}
// Walk backwards from cycle day `day` to find the phase that came before this one
function getPrevPhase(day, periodStart, cycleLen) {
  cycleLen = normalizeCycleLen(cycleLen);
  const cur = getPhase(addDays(periodStart, day - 1), periodStart, cycleLen);
  for (let k = 1; k < cycleLen; k++) {
    const d = ((day - 1 - k) % cycleLen + cycleLen) % cycleLen;
    const ph = getPhase(addDays(periodStart, d), periodStart, cycleLen);
    if (ph !== cur) return ph;
  }
  return null;
}
// Calendar-method estimate, deliberately coarse (no percentages):
// "high" inside the estimated fertile window (5 days before → 1 day after the
// estimated ovulation day), "low" outside it, "none" before tracking began.
function getFertilityLevel(date, periodStart, cycleLen) {
  cycleLen = normalizeCycleLen(cycleLen);
  const day = getCycleDay(date, periodStart, cycleLen);
  if (!day) return "none";
  const ovDay = cycleLen - 14;
  return day >= ovDay - 5 && day <= ovDay + 1 ? "high" : "low";
}

// Reminder dates for calendar export (Google Calendar sync and .ics download
// both use this, so they always agree). Local calendar dates, "YYYY-MM-DD".
// Offsets from each cycle's day 1 are unchanged from the original exporters:
//   fertile    +ovDay−6  → first day of the estimated fertile window
//   fasting    +5       → cycle day 6
//   periodWarn +cycleLen−2 → 2 days before the next cycle starts
// periodStart: "YYYY-MM-DD" string or Date. Invalid start → [].
function getReminderDates({ periodStart, cycleLen, numCycles }) {
  cycleLen = normalizeCycleLen(cycleLen);
  const start = typeof periodStart === "string" ? parseLocal(periodStart) : dayStart(periodStart);
  if (Number.isNaN(start.getTime())) return [];
  const ovDay = cycleLen - 14;
  const out = [];
  for (let c = 0; c < numCycles; c++) {
    const cycleStart = addDays(start, c * cycleLen);
    out.push({
      fertile: isoDate(addDays(cycleStart, ovDay - 6)),
      fasting: isoDate(addDays(cycleStart, 5)),
      periodWarn: isoDate(addDays(cycleStart, cycleLen - 2)),
    });
  }
  return out;
}

export {
  getOvulationDay, isInFertileWindow,
  getReminderDates,
  CYCLE_MIN, CYCLE_MAX, CYCLE_DEFAULT, normalizeCycleLen, isValidDateString,
  addDays, dayStart, daysBetween, fmt, isoDate, parseLocal,
  getPhase, getCycleDay, getCycleStart, getPrevPhase, getFertilityLevel,
};
