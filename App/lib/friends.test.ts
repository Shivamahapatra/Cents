import { describe, expect, it } from "vitest";
import {
  canResetFriendMfa,
  checkOwnerRateLimit,
  generateTemporaryPassword,
  needsPasswordChange,
  RATE_LIMIT_ERROR,
  validateFriendEmail,
} from "./friends";

describe("validateFriendEmail", () => {
  it("trims and lowercases valid emails", () => {
    expect(validateFriendEmail("  Priya.Sharma@Example.COM  ")).toEqual({
      ok: true,
      value: "priya.sharma@example.com",
    });
  });

  it("rejects empty, invalid, whitespace, control characters, and oversized emails", () => {
    expect(validateFriendEmail("").ok).toBe(false);
    expect(validateFriendEmail("   ").ok).toBe(false);
    expect(validateFriendEmail("no-at-sign.com").ok).toBe(false);
    expect(validateFriendEmail("user@localhost").ok).toBe(false);
    expect(validateFriendEmail("user..name@example.com").ok).toBe(false);
    expect(validateFriendEmail(".user@example.com").ok).toBe(false);
    expect(validateFriendEmail("user@-bad.com").ok).toBe(false);
    expect(validateFriendEmail("user name@example.com").ok).toBe(false);
    expect(validateFriendEmail("user\n@example.com").ok).toBe(false);
    expect(validateFriendEmail(`${"a".repeat(110)}@example.com`).ok).toBe(false);
  });
});

describe("generateTemporaryPassword", () => {
  it("generates a 20-char high-entropy password with all required character classes", () => {
    const pw = generateTemporaryPassword();
    expect(pw.length).toBe(20);
    expect(/[A-Z]/.test(pw)).toBe(true);
    expect(/[a-z]/.test(pw)).toBe(true);
    expect(/[2-9]/.test(pw)).toBe(true);
    expect(/[!@#$%^&*\-_+=]/.test(pw)).toBe(true);
    expect(/[0O1lI]/.test(pw)).toBe(false);
  });

  it("produces unique values on successive calls", () => {
    const set = new Set(Array.from({ length: 10 }, () => generateTemporaryPassword()));
    expect(set.size).toBe(10);
  });
});

describe("checkOwnerRateLimit", () => {
  it("allows calls below burst and 10-minute thresholds", () => {
    const now = Date.UTC(2026, 10, 23, 12, 0, 0);
    expect(checkOwnerRateLimit([], now)).toEqual({ allowed: true });
    expect(
      checkOwnerRateLimit(
        [new Date(now - 10_000).toISOString(), new Date(now - 20_000).toISOString()],
        now,
      ),
    ).toEqual({ allowed: true });
  });

  it("blocks on >= 3 actions within 1 minute", () => {
    const now = Date.UTC(2026, 10, 23, 12, 0, 0);
    const res = checkOwnerRateLimit(
      [
        new Date(now - 5_000).toISOString(),
        new Date(now - 15_000).toISOString(),
        new Date(now - 45_000).toISOString(),
      ],
      now,
    );
    expect(res).toEqual({ allowed: false, error: RATE_LIMIT_ERROR });
  });

  it("blocks on >= 10 actions within 10 minutes", () => {
    const now = Date.UTC(2026, 10, 23, 12, 0, 0);
    const tenStamps = Array.from({ length: 10 }, (_, idx) =>
      new Date(now - (idx + 2) * 60_000).toISOString(),
    );
    // Notice timestamps older than 10 min don't count; let's keep all 10 inside 9.5 minutes
    const recentTen = Array.from({ length: 10 }, (_, idx) =>
      new Date(now - (idx * 45_000 + 70_000)).toISOString(),
    );
    expect(checkOwnerRateLimit(recentTen, now)).toEqual({
      allowed: false,
      error: RATE_LIMIT_ERROR,
    });
    // Mixing old (>10m) entries shouldn't block
    expect(checkOwnerRateLimit([tenStamps[9]], now)).toEqual({ allowed: true });
  });
});

describe("canResetFriendMfa", () => {
  const actorId = "11111111-1111-1111-1111-111111111111";
  const friendId = "22222222-2222-2222-2222-222222222222";

  it("allows resetting MFA only for non-owner customers with an auth account", () => {
    expect(
      canResetFriendMfa(
        { role: "customer", is_owner: false, user_id: friendId },
        actorId,
      ),
    ).toBe(true);
  });

  it("blocks owner, self, auditor, and users without auth logins", () => {
    expect(
      canResetFriendMfa({ role: "customer", is_owner: true, user_id: friendId }, actorId),
    ).toBe(false);
    expect(
      canResetFriendMfa({ role: "customer", is_owner: false, user_id: actorId }, actorId),
    ).toBe(false);
    expect(
      canResetFriendMfa({ role: "auditor", is_owner: false, user_id: friendId }, actorId),
    ).toBe(false);
    expect(
      canResetFriendMfa({ role: "customer", is_owner: false, user_id: null }, actorId),
    ).toBe(false);
  });
});

describe("needsPasswordChange", () => {
  it("gates only customer accounts with must_change_password = true", () => {
    expect(needsPasswordChange("customer", true)).toBe(true);
    expect(needsPasswordChange("customer", false)).toBe(false);
    expect(needsPasswordChange("customer", null)).toBe(false);
    expect(needsPasswordChange("auditor", true)).toBe(false);
    expect(needsPasswordChange(null, true)).toBe(false);
  });
});
