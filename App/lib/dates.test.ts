import { describe, expect, it } from "vitest";
import {
  currentMonthIST,
  formatDate,
  formatDateTimeIST,
  isValidDate,
  isValidMonth,
  monthBounds,
  monthLabel,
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
});

