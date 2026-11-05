import { describe, expect, it } from "vitest";
import { formatFyCode, fyBounds, fyLabel, fyOf, listFys } from "@/lib/financialYear";

describe("financialYear helpers", () => {
  describe("fyOf", () => {
    it("handles 31 March (last day of previous FY)", () => {
      const info = fyOf("2026-03-31");
      expect(info.startYear).toBe(2025);
      expect(info.endYear).toBe(2026);
      expect(info.code).toBe("2025-26");
      expect(info.label).toBe("FY 2025-26");
      expect(info.start).toBe("2025-04-01");
      expect(info.end).toBe("2026-03-31");
    });

    it("handles 1 April (first day of new FY)", () => {
      const info = fyOf("2026-04-01");
      expect(info.startYear).toBe(2026);
      expect(info.endYear).toBe(2027);
      expect(info.code).toBe("2026-27");
      expect(info.label).toBe("FY 2026-27");
      expect(info.start).toBe("2026-04-01");
      expect(info.end).toBe("2027-03-31");
    });

    it("handles mid-year dates", () => {
      const info = fyOf("2026-11-05");
      expect(info.code).toBe("2026-27");
      expect(info.startYear).toBe(2026);
    });

    it("handles leap year date (29 Feb)", () => {
      const info = fyOf("2028-02-29");
      expect(info.code).toBe("2027-28");
      expect(info.startYear).toBe(2027);
      expect(info.endYear).toBe(2028);
    });

    it("handles UTC timestamp converting to IST across midnight boundary", () => {
      // 18:29:59 UTC on 31 March is 23:59:59 IST on 31 March (FY 2025-26)
      const justBefore = new Date("2026-03-31T18:29:59.000Z");
      expect(fyOf(justBefore).code).toBe("2025-26");

      // 18:30:00 UTC on 31 March is 00:00:00 IST on 1 April (FY 2026-27)
      const justAfter = new Date("2026-03-31T18:30:00.000Z");
      expect(fyOf(justAfter).code).toBe("2026-27");
    });
  });

  describe("formatFyCode and fyLabel", () => {
    it("formats start years into standard codes", () => {
      expect(formatFyCode(2026)).toBe("2026-27");
      expect(formatFyCode(2099)).toBe("2099-00");
    });

    it("produces standard labels", () => {
      expect(fyLabel("2026-27")).toBe("FY 2026-27");
      expect(fyLabel(2026)).toBe("FY 2026-27");
      expect(fyLabel({ startYear: 2026 })).toBe("FY 2026-27");
      expect(fyLabel("FY 2026-27")).toBe("FY 2026-27");
    });
  });

  describe("fyBounds", () => {
    it("returns correct start and end dates", () => {
      expect(fyBounds("2026-27")).toEqual({
        start: "2026-04-01",
        end: "2027-03-31",
      });
      expect(fyBounds(2026)).toEqual({
        start: "2026-04-01",
        end: "2027-03-31",
      });
    });
  });

  describe("listFys", () => {
    it("generates descending list from tracking start to current date", () => {
      const list = listFys("2024-05", "2026-11-05");
      expect(list.map((f) => f.code)).toEqual(["2026-27", "2025-26", "2024-25"]);
    });

    it("handles same-year tracking start and today", () => {
      const list = listFys("2026-04-01", "2026-11-05");
      expect(list.map((f) => f.code)).toEqual(["2026-27"]);
    });

    it("handles unconfigured tracking start (defaults to current FY)", () => {
      const list = listFys(null, "2026-11-05");
      expect(list.map((f) => f.code)).toEqual(["2026-27"]);
    });
  });
});
