import { describe, expect, it } from "vitest";
import {
  currentMonthIST,
  dateKeyInIST,
  firstOfMonthIST,
  formatDate,
  formatDateTimeIST,
  isMonthBeforeTrackingStart,
  isValidDate,
  isValidMonth,
  monthBounds,
  monthLabel,
  msUntilNextMidnightIST,
  shiftMonth,
  todayIST,
} from "@/lib/dates";

describe("IST today and month", () => {
  it("uses IST, not UTC, around midnight", () => {
    // 2026-03-31 20:00 UTC is already 01:30 on 1 April in IST
    expect(todayIST(new Date("2026-03-31T20:00:00Z"))).toBe("2026-04-01");
    expect(currentMonthIST(new Date("2026-03-31T20:00:00Z"))).toBe("2026-04");
    // 18:29 UTC is 23:59 IST: still the same day
    expect(todayIST(new Date("2026-03-31T18:29:00Z"))).toBe("2026-03-31");
    // 18:30 UTC is exactly midnight IST: next day
    expect(todayIST(new Date("2026-03-31T18:30:00Z"))).toBe("2026-04-01");
  });

  it("rolls over the year correctly", () => {
    expect(todayIST(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01-01");
    expect(currentMonthIST(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01");
  });
});

describe("month helpers", () => {
  it("computes bounds with an exclusive end", () => {
    expect(monthBounds("2026-11")).toEqual({ start: "2026-11-01", end: "2026-12-01" });
    expect(monthBounds("2026-12")).toEqual({ start: "2026-12-01", end: "2027-01-01" });
    expect(monthBounds("2024-02")).toEqual({ start: "2024-02-01", end: "2024-03-01" });
  });

  it("shifts months across year boundaries", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-05", 0)).toBe("2026-05");
  });

  it("validates YYYY-MM", () => {
    expect(isValidMonth("2026-11")).toBe(true);
    expect(isValidMonth("2026-13")).toBe(false);
    expect(isValidMonth("2026-00")).toBe(false);
    expect(isValidMonth("26-11")).toBe(false);
    expect(isValidMonth("2026-1")).toBe(false);
  });

  it("labels months", () => {
    expect(monthLabel("2026-11")).toBe("November 2026");
  });
});

describe("date helpers", () => {
  it("validates real calendar dates", () => {
    expect(isValidDate("2024-02-29")).toBe(true);
    expect(isValidDate("2026-02-29")).toBe(false);
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2026-13-01")).toBe(false);
    expect(isValidDate("2026-1-1")).toBe(false);
    expect(isValidDate("not a date")).toBe(false);
  });

  it("formats dates and IST timestamps", () => {
    expect(formatDate("2026-11-03")).toBe("03 Nov 2026");
    expect(formatDateTimeIST("2026-03-31T20:00:00Z")).toMatch(/^01 Apr 2026, 1:30\s?am$/i);
  });

  it("normalizes YYYY-MM-DD strings and late-night timestamps into IST dates", () => {
    expect(dateKeyInIST("2026-11-05")).toBe("2026-11-05");
    // 18:15 UTC = 23:45 IST (still same calendar day in IST)
    expect(dateKeyInIST("2026-11-05T18:15:00Z")).toBe("2026-11-05");
    // 18:30 UTC = 00:00 IST next day
    expect(dateKeyInIST("2026-11-05T18:30:00Z")).toBe("2026-11-06");
    // Year boundary in IST (18:45 UTC on Dec 31 = 00:15 IST Jan 1)
    expect(dateKeyInIST("2026-12-31T18:45:00Z")).toBe("2027-01-01");
    expect(dateKeyInIST(new Date("2026-11-05T18:15:00Z"))).toBe("2026-11-05");
    expect(dateKeyInIST("not-a-date")).toBe("");
  });

  it("computes exact milliseconds until next IST midnight", () => {
    // 18:29 UTC = 23:59 IST -> 60,000 ms remaining
    expect(msUntilNextMidnightIST(new Date("2026-11-05T18:29:00Z"))).toBe(60_000);
    // 18:30 UTC = 00:00 IST -> 86,400,000 ms until following midnight
    expect(msUntilNextMidnightIST(new Date("2026-11-05T18:30:00Z"))).toBe(86_400_000);
    // 18:30:01 UTC = 00:00:01 IST -> 86,399,000 ms remaining
    expect(msUntilNextMidnightIST(new Date("2026-11-05T18:30:01Z"))).toBe(86_399_000);
  });

  it("normalizes tracking_start_month and compares first-of-month dates in IST", () => {
    expect(firstOfMonthIST("2026-12")).toBe("2026-12-01");
    expect(firstOfMonthIST("2026-12-01")).toBe("2026-12-01");
    expect(firstOfMonthIST("2026-12-15")).toBe("2026-12-01");
    // 2026-11-30T18:30:00Z = 2026-12-01 00:00 IST -> December 2026
    expect(firstOfMonthIST("2026-11-30T18:30:00Z")).toBe("2026-12-01");
    expect(firstOfMonthIST(null)).toBeNull();

    // Viewed month equal to tracking_start_month (2026-12-01 from Postgres)
    expect(isMonthBeforeTrackingStart("2026-12", "2026-12-01")).toBe(false);
    expect(isMonthBeforeTrackingStart("2026-12", "2026-12")).toBe(false);
    expect(isMonthBeforeTrackingStart("2026-12", "2026-12-15")).toBe(false);
    expect(isMonthBeforeTrackingStart("2026-12", "2026-11-30T18:30:00Z")).toBe(false);

    // Month before tracking_start_month
    expect(isMonthBeforeTrackingStart("2026-11", "2026-12-01")).toBe(true);

    // Month after tracking_start_month
    expect(isMonthBeforeTrackingStart("2027-01", "2026-12-01")).toBe(false);

    // Year boundary
    expect(isMonthBeforeTrackingStart("2026-12", "2027-01-01")).toBe(true);
    expect(isMonthBeforeTrackingStart("2027-01", "2027-01-01")).toBe(false);
    expect(isMonthBeforeTrackingStart("2026-12", "2026-12-31T18:30:00Z")).toBe(true);

    // Null / unconfigured
    expect(isMonthBeforeTrackingStart("2026-12", null)).toBe(false);
  });
});

