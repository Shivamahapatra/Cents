// Indian Financial Year helpers (1 April to 31 March, computed in Asia/Kolkata).
import { todayIST } from "@/lib/dates";

const TZ = "Asia/Kolkata";

export interface FinancialYearInfo {
  startYear: number;
  endYear: number;
  code: string; // e.g. "2026-27"
  label: string; // e.g. "FY 2026-27"
  start: string; // "2026-04-01"
  end: string; // "2027-03-31"
}

/** Formats startYear as FY code e.g. 2026 -> "2026-27" */
export function formatFyCode(startYear: number): string {
  const nextShort = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}-${nextShort}`;
}

/** Converts Date or date string to Indian financial year info. */
export function fyOf(input: string | Date): FinancialYearInfo {
  let dateStr: string;
  if (input instanceof Date) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(input);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    dateStr = `${get("year")}-${get("month")}-${get("day")}`;
  } else if (typeof input === "string") {
    // If it's an ISO timestamp with time component (contains 'T' or 'Z'), parse as Date in IST
    if (input.includes("T") || input.includes("Z")) {
      const dt = new Date(input);
      return fyOf(dt);
    }
    dateStr = input.trim();
  } else {
    dateStr = todayIST();
  }

  const [yStr, mStr] = dateStr.split("-");
  const year = Number(yStr);
  const month = Number(mStr);

  const startYear = month >= 4 ? year : year - 1;
  const endYear = startYear + 1;
  const code = formatFyCode(startYear);

  return {
    startYear,
    endYear,
    code,
    label: `FY ${code}`,
    start: `${startYear}-04-01`,
    end: `${endYear}-03-31`,
  };
}

/** Returns the display label e.g. "FY 2026-27" */
export function fyLabel(fy: string | number | { startYear: number }): string {
  if (typeof fy === "number") return `FY ${formatFyCode(fy)}`;
  if (typeof fy === "object" && fy !== null && "startYear" in fy) {
    return `FY ${formatFyCode(fy.startYear)}`;
  }
  const s = String(fy).trim();
  if (s.startsWith("FY ") || s.startsWith("fy ")) return s.toUpperCase();
  if (/^\d{4}$/.test(s)) return `FY ${formatFyCode(Number(s))}`;
  return `FY ${s}`;
}

/** Inclusive start and end dates for a financial year. */
export function fyBounds(fy: string | number): { start: string; end: string } {
  let startYear: number;
  if (typeof fy === "number") {
    startYear = fy;
  } else {
    const s = String(fy).replace(/^FY\s+/i, "").trim();
    const m = /^(\d{4})(-\d{2})?$/.exec(s);
    if (!m) {
      startYear = fyOf(new Date()).startYear;
    } else {
      startYear = Number(m[1]);
    }
  }
  const endYear = startYear + 1;
  return {
    start: `${startYear}-04-01`,
    end: `${endYear}-03-31`,
  };
}

/**
 * Returns list of financial years from tracking start up to today's FY (descending, newest first).
 */
export function listFys(
  trackingStartMonth: string | null,
  todayDate: string | Date = new Date(),
): FinancialYearInfo[] {
  const currentFy = fyOf(todayDate);
  const startFy = trackingStartMonth ? fyOf(trackingStartMonth) : currentFy;
  const minYear = Math.min(startFy.startYear, currentFy.startYear);
  const maxYear = Math.max(startFy.startYear, currentFy.startYear);

  const list: FinancialYearInfo[] = [];
  for (let y = maxYear; y >= minYear; y--) {
    const code = formatFyCode(y);
    list.push({
      startYear: y,
      endYear: y + 1,
      code,
      label: `FY ${code}`,
      start: `${y}-04-01`,
      end: `${y + 1}-03-31`,
    });
  }
  return list;
}
