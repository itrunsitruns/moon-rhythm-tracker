// Date and cycle calculations, moved verbatim from src/MoonRhythm.jsx.
// Pure functions: no React, no i18n, no localStorage.

function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate() + n); return d; }
// Whole calendar days from a to b. Both are snapped to local midnight first;
// rounding raw milliseconds made every afternoon count as the next day.
function dayStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function daysBetween(a, b) { return Math.round((dayStart(b) - dayStart(a)) / 86400000); }
function fmt(d) { return `${d.getMonth() + 1}/${d.getDate()}`; }
function isoDate(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function parseLocal(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }

function getPhase(date, periodStart, cycleLen) {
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
  const start = new Date(periodStart);
  const diff = daysBetween(start, date);
  if (diff < 0) return null;
  return (diff % cycleLen) + 1;
}

// Start date of the cycle that contains `date` (falls back to periodStart before tracking began)
function getCycleStart(date, periodStart, cycleLen) {
  const start = new Date(periodStart);
  const diff = daysBetween(start, date);
  if (diff < 0) return start;
  return addDays(start, Math.floor(diff / cycleLen) * cycleLen);
}
// Walk backwards from cycle day `day` to find the phase that came before this one
function getPrevPhase(day, periodStart, cycleLen) {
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
  const day = getCycleDay(date, periodStart, cycleLen);
  if (!day) return "none";
  const ovDay = cycleLen - 14;
  return day >= ovDay - 5 && day <= ovDay + 1 ? "high" : "low";
}

export {
  addDays, dayStart, daysBetween, fmt, isoDate, parseLocal,
  getPhase, getCycleDay, getCycleStart, getPrevPhase, getFertilityLevel,
};
