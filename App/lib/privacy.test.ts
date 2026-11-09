import { describe, expect, it } from "vitest";
import { needsPrivacyAck } from "@/lib/privacy";

describe("needsPrivacyAck", () => {
  it("requires acknowledgement for customer accounts without a timestamp", () => {
    expect(needsPrivacyAck("customer", null)).toBe(true);
    expect(needsPrivacyAck("customer", undefined)).toBe(true);
    expect(needsPrivacyAck("customer", "")).toBe(true);
    expect(needsPrivacyAck("customer", "   ")).toBe(true);
  });

  it("does not require acknowledgement if customer has already acknowledged", () => {
    expect(needsPrivacyAck("customer", "2026-11-09T10:00:00Z")).toBe(false);
  });

  it("never requires acknowledgement for auditor accounts", () => {
    expect(needsPrivacyAck("auditor", null)).toBe(false);
    expect(needsPrivacyAck("auditor", undefined)).toBe(false);
    expect(needsPrivacyAck("auditor", "2026-11-09T10:00:00Z")).toBe(false);
  });

  it("does not require acknowledgement for null role", () => {
    expect(needsPrivacyAck(null, null)).toBe(false);
  });
});

