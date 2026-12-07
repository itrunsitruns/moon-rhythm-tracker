/**
 * Google Calendar integration via OAuth 2.0 + Calendar API v3.
 * Also provides .ics file generation as a fallback.
 */
import { getReminderDates, parseLocal, addDays, isoDate } from "./cycle";

const SCOPES = "https://www.googleapis.com/auth/calendar.events";
const DISCOVERY_DOC = "https://www.googleapis.com/discovery/v1/apis/calendar/v3/rest";

let tokenClient = null;
let gapiInited = false;
let gisInited = false;

/** Load the Google API + GIS scripts dynamically */
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.defer = true;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

async function initGapi() {
  if (gapiInited) return;
  await loadScript("https://apis.google.com/js/api.js");
  await new Promise((resolve) => window.gapi.load("client", resolve));
  await window.gapi.client.init({
    discoveryDocs: [DISCOVERY_DOC],
  });
  gapiInited = true;
}

async function initGis(clientId) {
  if (gisInited) return;
  await loadScript("https://accounts.google.com/gsi/client");
  return new Promise((resolve) => {
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      callback: () => {}, // will be overridden per-request
    });
    gisInited = true;
    resolve();
  });
}

/** Request an access token (prompts user consent popup) */
function requestAccessToken() {
  return new Promise((resolve, reject) => {
    if (!tokenClient) {
      reject(new Error("GIS not initialized"));
      return;
    }
    tokenClient.callback = (resp) => {
      if (resp.error) reject(resp);
      else resolve(resp);
    };
    tokenClient.error_callback = reject;
    if (window.gapi.client.getToken() === null) {
      tokenClient.requestAccessToken({ prompt: "consent" });
    } else {
      tokenClient.requestAccessToken({ prompt: "" });
    }
  });
}

/**
 * Create a single Google Calendar event.
 * @param {{ summary, description, date, colorId }} evt
 *   date is an ISO string like "2026-04-15"
 */
async function createEvent({ summary, description, date, colorId }) {
  const resp = await window.gapi.client.calendar.events.insert({
    calendarId: "primary",
    resource: {
      summary,
      description,
      start: { date },
      // Google Calendar's end is exclusive: a one-day all-day event ends the next day.
      end: { date: nextDate(date) },
      colorId,
      reminders: {
        useDefault: false,
        overrides: [
          { method: "popup", minutes: 480 }, // 8h before (morning of)
        ],
      },
    },
  });
  return resp.result;
}

/** "YYYY-MM-DD" → the following local calendar day, "YYYY-MM-DD". */
export function nextDate(date) {
  return isoDate(addDays(parseLocal(date), 1));
}

/**
 * The reminder events for both exporters, from getReminderDates (src/cycle.js).
 * Each: { date: "YYYY-MM-DD", summary, description, colorId }.
 */
export function buildReminderEvents({ periodStart, cycleLen, numCycles, t }) {
  const events = [];
  getReminderDates({ periodStart, cycleLen, numCycles }).forEach((r) => {
    events.push(
      { date: r.fertile, summary: t("event.fertile"), description: t("tip.ovulation"), colorId: "11" }, // tomato
      { date: r.fasting, summary: t("event.fasting"), description: t("tip.follicular_gold"), colorId: "5" }, // banana
      { date: r.periodWarn, summary: t("event.period"), description: t("tip.menstrual"), colorId: "6" }, // tangerine
    );
  });
  return events;
}

/**
 * Sync cycle reminder events to Google Calendar.
 * @param {Object} opts
 * @param {string} opts.periodStart ISO date
 * @param {number} opts.cycleLen
 * @param {number} opts.numCycles how many future cycles to create
 * @param {function} opts.t i18n translate function
 * @returns {Promise<number>} number of events created
 */
export async function syncToGoogleCalendar({ periodStart, cycleLen, numCycles = 3, t }) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error("GOOGLE_CLIENT_ID_NOT_SET");

  await initGapi();
  await initGis(clientId);
  await requestAccessToken();

  let count = 0;
  for (const ev of buildReminderEvents({ periodStart, cycleLen, numCycles, t })) {
    await createEvent({ summary: ev.summary, description: ev.description, date: ev.date, colorId: ev.colorId });
    count++;
  }

  return count;
}

// ── .ics file generation (fallback) ──

function icsDate(d) {
  // YYYYMMDD for all-day events
  const dt = typeof d === "string" ? parseLocal(d) : d;
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function icsNextDay(d) {
  return icsDate(addDays(typeof d === "string" ? parseLocal(d) : d, 1));
}

/**
 * Generate an .ics file content and trigger download.
 */
export function downloadICS({ periodStart, cycleLen, numCycles = 6, t }) {
  const now = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z"; // DTSTAMP is UTC by spec
  const events = buildReminderEvents({ periodStart, cycleLen, numCycles, t }).map((item, k) => {
    const c = Math.floor(k / 3), i = k % 3;
    const uid = `moon-rhythm-${c}-${i}-${Date.now()}@moonrhythm`;
    return `BEGIN:VEVENT\r\nUID:${uid}\r\nDTSTAMP:${now}\r\nDTSTART;VALUE=DATE:${icsDate(item.date)}\r\nDTEND;VALUE=DATE:${icsNextDay(item.date)}\r\nSUMMARY:${item.summary}\r\nDESCRIPTION:${item.description}\r\nBEGIN:VALARM\r\nTRIGGER:-PT8H\r\nACTION:DISPLAY\r\nDESCRIPTION:${item.summary}\r\nEND:VALARM\r\nEND:VEVENT`;
  });

  const ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Moon Rhythm Tracker//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\n${events.join("\r\n")}\r\nEND:VCALENDAR`;

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "moon-rhythm-events.ics";
  a.click();
  URL.revokeObjectURL(url);
}
