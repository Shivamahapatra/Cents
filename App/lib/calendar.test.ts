import { describe, expect, it } from "vitest";
import {
  buildMonthCalendarData,
  daysInMonth,
  formatCompactRupees,
  getWeekdayMondayZero,
} from "./calendar";
import { type MonthDailySpendRow } from "./types";

describe("Calendar Helpers", () => {
  it("computes weekday with Monday = 0", () => {
    // 2026-11-01 is a Sunday -> 6
    expect(getWeekdayMondayZero("2026-11-01")).toBe(6);
    // 2026-11-02 is a Monday -> 0
    expect(getWeekdayMondayZero("2026-11-02")).toBe(0);
    // 2026-11-03 is Tuesday -> 1
    expect(getWeekdayMondayZero("2026-11-03")).toBe(1);
    // 2026-11-07 is Saturday -> 5
    expect(getWeekdayMondayZero("2026-11-07")).toBe(5);
  });

  it("handles daysInMonth for regular, leap and boundary months", () => {
    expect(daysInMonth("2026-02")).toBe(28); // 2026 is non-leap
    expect(daysInMonth("2024-02")).toBe(29); // 2024 is leap
    expect(daysInMonth("2026-04")).toBe(30);
    expect(daysInMonth("2026-11")).toBe(30);
    expect(daysInMonth("2026-12")).toBe(31);
  });

  it("formats compact Indian rupees accurately", () => {
    expect(formatCompactRupees(0)).toBe("");
    expect(formatCompactRupees(50000)).toBe("₹500");
    expect(formatCompactRupees(120000)).toBe("₹1.2k");
    expect(formatCompactRupees(1500000)).toBe("₹15k");
    expect(formatCompactRupees(15000000)).toBe("₹1.5L");
    expect(formatCompactRupees(25000000)).toBe("₹2.5L");
  });

  it("builds calendar grid correctly with Monday alignment", () => {
    // 2026-11-01 is Sunday, so 6 leading padding days (Mon-Sat of prev month)
    const cal = buildMonthCalendarData({
      month: "2026-11",
      dailySpendRows: [],
      trackingStartMonth: "2026-04",
      today: "2026-11-22",
    });

    expect(cal.weeks.length).toBeGreaterThanOrEqual(5);
    // First week must have 7 days
    expect(cal.weeks[0].length).toBe(7);
    // First 6 days are padding from Oct (isCurrentMonth: false)
    expect(cal.weeks[0][0].isCurrentMonth).toBe(false);
    expect(cal.weeks[0][5].isCurrentMonth).toBe(false);
    // 7th day is 1st of Nov
    expect(cal.weeks[0][6].isCurrentMonth).toBe(true);
    expect(cal.weeks[0][6].date).toBe("2026-11-01");
  });

  it("excludes emergency-reserve spend from daily spending total and heat", () => {
    const rows: MonthDailySpendRow[] = [
      {
        day_date: "2026-11-05",
        regular_spend_paise: 200000, // ₹2,000
        emergency_spend_paise: 5000000, // ₹50,000 from emergency reserve
        income_paise: 0,
        spend_count: 2,
        income_count: 0,
      },
    ];

    const cal = buildMonthCalendarData({
      month: "2026-11",
      dailySpendRows: rows,
      trackingStartMonth: "2026-04",
      today: "2026-11-22",
    });

    expect(cal.totalSpentPaise).toBe(200000); // Only regular spend
    expect(cal.totalEmergencySpendPaise).toBe(5000000);
    expect(cal.maxDaySpendPaise).toBe(200000);

    const d5 = cal.days.find((d) => d.date === "2026-11-05");
    expect(d5?.regularSpendPaise).toBe(200000);
    expect(d5?.emergencySpendPaise).toBe(5000000);
    // In current month with 22 days elapsed: avg = 200000 / 22 = 9091 paise.
    // Since 200000 > 9091, heatLevel is 3.
    expect(d5?.heatLevel).toBe(3);
  });

  it("calculates daily average as 'avg per day so far' in current month using elapsed days", () => {
    const rows: MonthDailySpendRow[] = [
      {
        day_date: "2026-11-10",
        regular_spend_paise: 220000, // ₹2,200
        emergency_spend_paise: 0,
        income_paise: 0,
        spend_count: 1,
        income_count: 0,
      },
    ];

    const cal = buildMonthCalendarData({
      month: "2026-11",
      dailySpendRows: rows,
      trackingStartMonth: "2026-04",
      today: "2026-11-22", // 22 days elapsed
    });

    expect(cal.averageLabel).toBe("avg per day so far");
    // 220000 / 22 = 10000 paise (₹100)
    expect(cal.dailyAveragePaise).toBe(10000);
  });

  it("calculates daily average using full month in past months", () => {
    const rows: MonthDailySpendRow[] = [
      {
        day_date: "2026-10-15",
        regular_spend_paise: 310000, // ₹3,100
        emergency_spend_paise: 0,
        income_paise: 0,
        spend_count: 1,
        income_count: 0,
      },
    ];

    const cal = buildMonthCalendarData({
      month: "2026-10", // 31 days in Oct
      dailySpendRows: rows,
      trackingStartMonth: "2026-04",
      today: "2026-11-22",
    });

    expect(cal.averageLabel).toBe("avg per day");
    // 310000 / 31 = 10000 paise
    expect(cal.dailyAveragePaise).toBe(10000);
  });

  it("counts no-spend days only up to today, never future days", () => {
    // In Nov 2026, today is 2026-11-22.
    // Days 1..22 = 22 days elapsed.
    // Spend on day 10 only -> 21 no-spend days.
    const rows: MonthDailySpendRow[] = [
      {
        day_date: "2026-11-10",
        regular_spend_paise: 100000,
        emergency_spend_paise: 0,
        income_paise: 0,
        spend_count: 1,
        income_count: 0,
      },
    ];

    const cal = buildMonthCalendarData({
      month: "2026-11",
      dailySpendRows: rows,
      trackingStartMonth: "2026-04",
      today: "2026-11-22",
    });

    expect(cal.noSpendDaysCount).toBe(21);
  });

  it("handles completely empty month without crashing", () => {
    const cal = buildMonthCalendarData({
      month: "2026-05",
      dailySpendRows: [],
      trackingStartMonth: "2026-04",
      today: "2026-11-22",
    });

    expect(cal.totalSpentPaise).toBe(0);
    expect(cal.totalIncomePaise).toBe(0);
    expect(cal.totalExpensesPaise).toBe(0);
    expect(cal.netSpendPaise).toBe(0);
    expect(cal.dailyAveragePaise).toBe(0);
    expect(cal.highestDay).toBeNull();
    expect(cal.noSpendDaysCount).toBe(31); // 31 days in May
  });

  it("computes totalExpensesPaise and netSpendPaise when expenses exceed income and when income yields a surplus", () => {
    const netOutflowCal = buildMonthCalendarData({
      month: "2026-11",
      dailySpendRows: [
        {
          day_date: "2026-11-04",
          regular_spend_paise: 15_000_00,
          emergency_spend_paise: 2_000_00,
          income_paise: 9_000_00, // net after TDS
          spend_count: 3,
          income_count: 1,
        },
      ],
      trackingStartMonth: "2026-04",
      today: "2026-11-20",
    });

    expect(netOutflowCal.totalSpentPaise).toBe(15_000_00);
    expect(netOutflowCal.totalEmergencySpendPaise).toBe(2_000_00);
    expect(netOutflowCal.totalExpensesPaise).toBe(17_000_00);
    expect(netOutflowCal.totalIncomePaise).toBe(9_000_00);
    expect(netOutflowCal.netSpendPaise).toBe(8_000_00);

    const surplusCal = buildMonthCalendarData({
      month: "2026-12",
      dailySpendRows: [
        {
          day_date: "2026-12-01",
          regular_spend_paise: 5_000_00,
          emergency_spend_paise: 0,
          income_paise: 18_000_00, // net after TDS
          spend_count: 1,
          income_count: 1,
        },
      ],
      trackingStartMonth: "2026-04",
      today: "2026-12-10",
    });

    expect(surplusCal.totalExpensesPaise).toBe(5_000_00);
    expect(surplusCal.totalIncomePaise).toBe(18_000_00);
    expect(surplusCal.netSpendPaise).toBe(-13_000_00);
  });

  it("moves isToday and elapsed-day metrics cleanly when today rolls across midnight and month boundary", () => {
    const rows: MonthDailySpendRow[] = [
      {
        day_date: "2026-11-10",
        regular_spend_paise: 30_000_00,
        emergency_spend_paise: 0,
        income_paise: 0,
        spend_count: 1,
        income_count: 0,
      },
    ];

    const beforeMidnight = buildMonthCalendarData({
      month: "2026-11",
      dailySpendRows: rows,
      trackingStartMonth: "2026-04",
      today: "2026-11-29",
    });
    expect(beforeMidnight.days.find((d) => d.date === "2026-11-29")?.isToday).toBe(true);
    expect(beforeMidnight.days.find((d) => d.date === "2026-11-30")?.isToday).toBe(false);
    expect(beforeMidnight.averageLabel).toBe("avg per day so far");
    expect(beforeMidnight.noSpendDaysCount).toBe(28);

    const afterMidnightSameMonth = buildMonthCalendarData({
      month: "2026-11",
      dailySpendRows: rows,
      trackingStartMonth: "2026-04",
      today: "2026-11-30",
    });
    expect(afterMidnightSameMonth.days.find((d) => d.date === "2026-11-29")?.isToday).toBe(false);
    expect(afterMidnightSameMonth.days.find((d) => d.date === "2026-11-30")?.isToday).toBe(true);
    expect(afterMidnightSameMonth.noSpendDaysCount).toBe(29);

    const nextMonthDec = buildMonthCalendarData({
      month: "2026-11",
      dailySpendRows: rows,
      trackingStartMonth: "2026-04",
      today: "2026-12-01",
    });
    expect(nextMonthDec.days.some((d) => d.isToday)).toBe(false);
    expect(nextMonthDec.averageLabel).toBe("avg per day");
    expect(nextMonthDec.noSpendDaysCount).toBe(29);
  });

  it("buckets ISO timestamp day_date values using Asia/Kolkata dates", () => {
    const cal = buildMonthCalendarData({
      month: "2026-11",
      dailySpendRows: [
        {
          // 18:15 UTC = 23:45 IST on 2026-11-05
          day_date: "2026-11-05T18:15:00Z",
          regular_spend_paise: 1_500_00,
          emergency_spend_paise: 0,
          income_paise: 0,
          spend_count: 1,
          income_count: 0,
        },
        {
          // 18:45 UTC = 00:15 IST on 2026-11-06
          day_date: "2026-11-05T18:45:00Z",
          regular_spend_paise: 2_500_00,
          emergency_spend_paise: 0,
          income_paise: 0,
          spend_count: 1,
          income_count: 0,
        },
      ],
      trackingStartMonth: "2026-04",
      today: "2026-11-20",
    });

    expect(cal.days.find((d) => d.date === "2026-11-05")?.regularSpendPaise).toBe(1_500_00);
    expect(cal.days.find((d) => d.date === "2026-11-06")?.regularSpendPaise).toBe(2_500_00);
  });

  it("handles YYYY-MM-DD trackingStartMonth accurately for equal month, previous month, next month, and year boundary", () => {
    const firstTracked = buildMonthCalendarData({
      month: "2026-12",
      dailySpendRows: [],
      trackingStartMonth: "2026-12-01",
      today: "2026-12-05",
    });
    expect(firstTracked.days.every((d) => !d.isBeforeTrackingStart)).toBe(true);
    expect(firstTracked.noSpendDaysCount).toBe(5); // Dec 1..5 elapsed

    const monthBefore = buildMonthCalendarData({
      month: "2026-11",
      dailySpendRows: [],
      trackingStartMonth: "2026-12-01",
      today: "2026-12-05",
    });
    expect(monthBefore.days.every((d) => d.isBeforeTrackingStart)).toBe(true);
    expect(monthBefore.noSpendDaysCount).toBe(0);

    const monthAfterAcrossYear = buildMonthCalendarData({
      month: "2027-01",
      dailySpendRows: [],
      trackingStartMonth: "2026-12-01",
      today: "2027-01-03",
    });
    expect(monthAfterAcrossYear.days.every((d) => !d.isBeforeTrackingStart)).toBe(true);
    expect(monthAfterAcrossYear.noSpendDaysCount).toBe(3);

    const decBeforeJanYearStart = buildMonthCalendarData({
      month: "2026-12",
      dailySpendRows: [],
      trackingStartMonth: "2027-01-01",
      today: "2027-01-03",
    });
    expect(decBeforeJanYearStart.days.every((d) => d.isBeforeTrackingStart)).toBe(true);
    expect(decBeforeJanYearStart.noSpendDaysCount).toBe(0);
  });
});
