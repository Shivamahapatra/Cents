// Date helpers. "Today" and month boundaries are always computed in Asia/Kolkata (IST),
// because the server runs in UTC. Months are by entry_date and formatted YYYY-MM.

const TZ = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Today's date in IST as YYYY-MM-DD. */
export function todayIST(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Resolves a YYYY-MM-DD calendar date or ISO timestamp into an IST YYYY-MM-DD key. */
export function dateKeyInIST(input: string | Date): string {
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const dt = new Date(trimmed);
    return Number.isNaN(dt.getTime()) ? "" : todayIST(dt);
  }
  return Number.isNaN(input.getTime()) ? "" : todayIST(input);
}

/**
 * Normalizes a month string (YYYY-MM), calendar date (YYYY-MM-DD), timestamp, or Date
 * to a plain first-of-month YYYY-MM-01 date in Asia/Kolkata (IST).
 */
export function firstOfMonthIST(input: string | Date | null | undefined): string | null {
  if (input == null) return null;
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (isValidMonth(trimmed)) return `${trimmed}-01`;
    const key = dateKeyInIST(trimmed);
    return key && isValidDate(key) ? `${key.slice(0, 7)}-01` : null;
  }
  const key = dateKeyInIST(input);
  return key && isValidDate(key) ? `${key.slice(0, 7)}-01` : null;
}

/**
 * Returns true when `viewedMonth` is strictly before `trackingStartMonth`,
 * comparing plain first-of-month YYYY-MM-01 dates in Asia/Kolkata.
 */
export function isMonthBeforeTrackingStart(
  viewedMonth: string | Date,
  trackingStartMonth: string | Date | null | undefined,
): boolean {
  const viewedFirst = firstOfMonthIST(viewedMonth);
  const startFirst = firstOfMonthIST(trackingStartMonth);
  if (!viewedFirst || !startFirst) return false;
  return viewedFirst < startFirst;
}

/** Milliseconds remaining until the next midnight in Asia/Kolkata (IST). */
export function msUntilNextMidnightIST(now: Date = new Date()): number {
  const istMs = now.getTime() + IST_OFFSET_MS;
  const msIntoDay = ((istMs % DAY_MS) + DAY_MS) % DAY_MS;
  return DAY_MS - msIntoDay;
}

/** Current month in IST as YYYY-MM. */
export function currentMonthIST(now: Date = new Date()): string {
  return todayIST(now).slice(0, 7);
}

export function isValidMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** True only for real calendar dates written as YYYY-MM-DD (rejects 2026-02-30). */
export function isValidDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** First day of the month and first day of the next month (exclusive end), as YYYY-MM-DD. */
export function monthBounds(month: string): { start: string; end: string } {
  const next = shiftMonth(month, 1);
  return { start: `${month}-01`, end: `${next}-01` };
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const index = y * 12 + (m - 1) + delta;
  const ny = Math.floor(index / 12);
  const nm = (index % 12) + 1;
  return `${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** "2026-11-03" -> "03 Nov 2026". */
export function formatDate(date: string): string {
  const [y, m, d] = date.split("-");
  return `${d} ${MONTH_NAMES[Number(m) - 1].slice(0, 3)} ${y}`;
}

/** Formats a timestamp (ISO string) in IST, e.g. "03 Nov 2026, 4:37 pm". */
export function formatDateTimeIST(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, day: "2-digit", month: "short", year: "numeric",
  }).format(dt);
  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true,
  }).format(dt);
  return `${day}, ${time}`;
}

