import { describe, expect, it } from "vitest";
import {
  daysSinceIST,
  formatActivityDateRelative,
  getInactivityStatus,
  INACTIVE_DAYS_THRESHOLD,
  LONG_INACTIVE_DAYS_THRESHOLD,
} from "./friendActivity";

describe("friendActivity thresholds", () => {
  it("exports 30 and 60 day inactivity thresholds", () => {
    expect(INACTIVE_DAYS_THRESHOLD).toBe(30);
    expect(LONG_INACTIVE_DAYS_THRESHOLD).toBe(60);
  });
});

describe("daysSinceIST & formatActivityDateRelative", () => {
  // 2026-12-03 12:00 IST = 2026-12-03T06:30:00Z
  const now = new Date("2026-12-03T06:30:00Z");

  it("returns Never when timestamp is missing or invalid", () => {
    expect(formatActivityDateRelative(null, now)).toBe("Never");
    expect(formatActivityDateRelative(undefined, now)).toBe("Never");
    expect(formatActivityDateRelative("", now)).toBe("Never");
    expect(formatActivityDateRelative("not-a-date", now)).toBe("Never");
  });

  it("formats Today, Yesterday, and N days ago in Asia/Kolkata", () => {
    expect(formatActivityDateRelative("2026-12-03T01:00:00Z", now)).toBe("3 Dec, Today");
    expect(formatActivityDateRelative("2026-12-02T10:00:00Z", now)).toBe("2 Dec, Yesterday");
    expect(formatActivityDateRelative("2026-11-12T08:00:00Z", now)).toBe("12 Nov, 21 days ago");
  });

  it("respects IST midnight boundary rather than UTC date", () => {
    // 2026-12-02T18:29:00Z is 2026-12-02 23:59 IST (Yesterday relative to 3 Dec IST)
    expect(formatActivityDateRelative("2026-12-02T18:29:00Z", now)).toBe("2 Dec, Yesterday");
    // 2026-12-02T18:31:00Z is 2026-12-03 00:01 IST (Today relative to 3 Dec IST)
    expect(formatActivityDateRelative("2026-12-02T18:31:00Z", now)).toBe("3 Dec, Today");
  });

  it("includes year when activity timestamp is in a prior IST year", () => {
    const prior = "2025-11-12T08:00:00Z";
    expect(daysSinceIST(prior, now)).toBe(386);
    expect(formatActivityDateRelative(prior, now)).toBe("12 Nov 2025, 386 days ago");
  });
});

describe("getInactivityStatus", () => {
  const now = new Date("2026-12-05T06:30:00Z"); // 2026-12-05 IST

  function daysAgoIso(days: number): string {
    return new Date(now.getTime() - days * 86_400_000).toISOString();
  }

  it("returns null below 30 days, inactive at 30..59 days, and long_inactive at 60+ days", () => {
    const base = {
      role: "customer" as const,
      is_owner: false,
      is_demo: false,
      created_at: daysAgoIso(120),
    };

    expect(getInactivityStatus({ ...base, last_ledger_update_at: daysAgoIso(0) }, now)).toBeNull();
    expect(getInactivityStatus({ ...base, last_ledger_update_at: daysAgoIso(29) }, now)).toBeNull();
    expect(getInactivityStatus({ ...base, last_ledger_update_at: daysAgoIso(30) }, now)).toBe(
      "inactive",
    );
    expect(getInactivityStatus({ ...base, last_ledger_update_at: daysAgoIso(59) }, now)).toBe(
      "inactive",
    );
    expect(getInactivityStatus({ ...base, last_ledger_update_at: daysAgoIso(60) }, now)).toBe(
      "long_inactive",
    );
    expect(getInactivityStatus({ ...base, last_ledger_update_at: daysAgoIso(95) }, now)).toBe(
      "long_inactive",
    );
  });

  it("excludes owner, auditor, and demo accounts regardless of age", () => {
    const stale = {
      created_at: daysAgoIso(150),
      last_ledger_update_at: daysAgoIso(95),
    };

    expect(
      getInactivityStatus({ ...stale, role: "customer", is_owner: true, is_demo: false }, now),
    ).toBeNull();
    expect(
      getInactivityStatus({ ...stale, role: "auditor", is_owner: false, is_demo: false }, now),
    ).toBeNull();
    expect(
      getInactivityStatus({ ...stale, role: "customer", is_owner: false, is_demo: true }, now),
    ).toBeNull();
  });

  it("falls back to created_at when last_ledger_update_at is null", () => {
    expect(
      getInactivityStatus(
        {
          role: "customer",
          is_owner: false,
          is_demo: false,
          created_at: daysAgoIso(5),
          last_ledger_update_at: null,
        },
        now,
      ),
    ).toBeNull();

    expect(
      getInactivityStatus(
        {
          role: "customer",
          is_owner: false,
          is_demo: false,
          created_at: daysAgoIso(35),
          last_ledger_update_at: null,
        },
        now,
      ),
    ).toBe("inactive");

    expect(
      getInactivityStatus(
        {
          role: "customer",
          is_owner: false,
          is_demo: false,
          created_at: daysAgoIso(70),
          last_ledger_update_at: null,
        },
        now,
      ),
    ).toBe("long_inactive");
  });

  it("returns null before migration 00017 is applied (undefined field)", () => {
    expect(
      getInactivityStatus(
        {
          role: "customer",
          is_owner: false,
          created_at: daysAgoIso(100),
          last_ledger_update_at: undefined,
        },
        now,
      ),
    ).toBeNull();
  });
});
