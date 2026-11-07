import { describe, expect, it } from "vitest";
import { escapeLikeWildcards, isUuid, validateCategoryName, validateDisplayName, validateIncome, validateNoteBody, validateSettings, validateTransaction } from "@/lib/validation";

const incomeBase = {
  entry_date: "2026-11-03",
  amount: "1,000",
  source: "Freelance",
  client: "",
  invoice_number: "",
  tds: "",
  note: "",
};

const txBase = {
  entry_date: "2026-11-03",
  amount: "250.50",
  category_id: "123e4567-e89b-12d3-a456-426614174000",
  note: "",
  payment_method: "",
  tax_flag: "unsure",
};

describe("validateIncome", () => {
  it("accepts a minimal valid entry", () => {
    const r = validateIncome(incomeBase);
    expect(r).toEqual({
      ok: true,
      value: {
        entry_date: "2026-11-03",
        amount_paise: 100000,
        source: "Freelance",
        client: null,
        invoice_number: null,
        tds_paise: 0,
        tax_flag: "unsure",
        note: null,
      },
    });
  });

  it("accepts valid tax flags and rejects invalid tax flag for income", () => {
    const r1 = validateIncome({ ...incomeBase, tax_flag: "business" });
    expect(r1.ok && r1.value.tax_flag).toBe("business");
    const r2 = validateIncome({ ...incomeBase, tax_flag: "personal" });
    expect(r2.ok && r2.value.tax_flag).toBe("personal");
    const r3 = validateIncome({ ...incomeBase, tax_flag: "other" });
    expect(r3.ok).toBe(false);
  });

  it("rejects TDS greater than the amount", () => {
    const r = validateIncome({ ...incomeBase, tds: "1,000.01" });
    expect(r).toEqual({ ok: false, error: "TDS cannot be more than the amount." });
  });

  it("allows TDS equal to the amount", () => {
    const r = validateIncome({ ...incomeBase, tds: "1000" });
    expect(r.ok).toBe(true);
  });

  it("requires a source and a real date", () => {
    expect(validateIncome({ ...incomeBase, source: "  " }).ok).toBe(false);
    expect(validateIncome({ ...incomeBase, entry_date: "2026-02-30" }).ok).toBe(false);
  });

  it("enforces text length limits", () => {
    expect(validateIncome({ ...incomeBase, note: "x".repeat(501) }).ok).toBe(false);
    expect(validateIncome({ ...incomeBase, note: "x".repeat(500) }).ok).toBe(true);
    expect(validateIncome({ ...incomeBase, source: "x".repeat(81) }).ok).toBe(false);
  });

  it("strips control characters and trims", () => {
    const r = validateIncome({ ...incomeBase, source: "  Pay\u0000check\n " });
    expect(r.ok && r.value.source).toBe("Pay check");
  });
});

describe("validateTransaction", () => {
  it("accepts a valid entry", () => {
    const r = validateTransaction(txBase);
    expect(r.ok && r.value.amount_paise).toBe(25050);
    expect(r.ok && r.value.tax_flag).toBe("unsure");
    expect(r.ok && r.value.from_emergency).toBe(false);
  });

  it("handles from_emergency flag", () => {
    const r = validateTransaction({ ...txBase, from_emergency: true });
    expect(r.ok && r.value.from_emergency).toBe(true);
  });

  it("rejects a bad category id and tax flag", () => {
    expect(validateTransaction({ ...txBase, category_id: "nope" }).ok).toBe(false);
    expect(validateTransaction({ ...txBase, tax_flag: "other" }).ok).toBe(false);
  });

  it("rejects zero or malformed amounts", () => {
    expect(validateTransaction({ ...txBase, amount: "0" }).ok).toBe(false);
    expect(validateTransaction({ ...txBase, amount: "1e3" }).ok).toBe(false);
  });
});

describe("validateSettings", () => {
  const validSettings = {
    opening_balance: "10,000",
    balance_floor: "15,000",
    warning_buffer: "5,000",
    emergency_target: "500",
    floor_basis: "total",
    tracking_start_month: "2026-11",
  };

  it("accepts valid settings and normalizes start month", () => {
    const r = validateSettings(validSettings);
    expect(r).toEqual({
      ok: true,
      value: {
        opening_balance_paise: 1000000,
        balance_floor_paise: 1500000,
        warning_buffer_paise: 500000,
        emergency_target_paise: 50000,
        floor_basis: "total",
        tracking_start_month: "2026-11-01",
      },
    });
  });

  it("accepts zero for balances and buffers", () => {
    const r = validateSettings({
      ...validSettings,
      opening_balance: "0",
      balance_floor: "0",
      warning_buffer: "0",
      emergency_target: "0",
    });
    expect(r.ok && r.value.opening_balance_paise).toBe(0);
    expect(r.ok && r.value.balance_floor_paise).toBe(0);
    expect(r.ok && r.value.warning_buffer_paise).toBe(0);
    expect(r.ok && r.value.emergency_target_paise).toBe(0);
  });

  it("allows empty tracking start month (unconfigured)", () => {
    const r = validateSettings({ ...validSettings, tracking_start_month: "" });
    expect(r.ok && r.value.tracking_start_month).toBeNull();
  });

  it("accepts already formatted YYYY-MM-01", () => {
    const r = validateSettings({ ...validSettings, tracking_start_month: "2026-04-01" });
    expect(r.ok && r.value.tracking_start_month).toBe("2026-04-01");
  });

  it("rejects invalid floor basis", () => {
    const r = validateSettings({ ...validSettings, floor_basis: "invalid" });
    expect(r.ok).toBe(false);
  });

  it("rejects negative amounts", () => {
    const r = validateSettings({ ...validSettings, opening_balance: "-100" });
    expect(r.ok).toBe(false);
  });

  it("rejects malformed start month", () => {
    expect(validateSettings({ ...validSettings, tracking_start_month: "2026-13" }).ok).toBe(false);
    expect(validateSettings({ ...validSettings, tracking_start_month: "1999-01" }).ok).toBe(false);
    expect(validateSettings({ ...validSettings, tracking_start_month: "november" }).ok).toBe(false);
  });
});

describe("validateCategoryName", () => {
  it("requires a name and limits its length", () => {
    expect(validateCategoryName("   ").ok).toBe(false);
    expect(validateCategoryName("x".repeat(61)).ok).toBe(false);
    expect(validateCategoryName(" Rent ")).toEqual({ ok: true, value: "Rent" });
  });
});

describe("validateNoteBody", () => {
  it("requires non-empty text", () => {
    expect(validateNoteBody("   ").ok).toBe(false);
    expect(validateNoteBody("").ok).toBe(false);
  });

  it("limits length to 2000 characters", () => {
    expect(validateNoteBody("x".repeat(2001)).ok).toBe(false);
    expect(validateNoteBody("x".repeat(2000)).ok).toBe(true);
  });

  it("trims and strips control characters", () => {
    const res = validateNoteBody("  Please review\u0000this voucher.\n ");
    expect(res).toEqual({ ok: true, value: "Please review this voucher." });
  });
});

describe("escapeLikeWildcards", () => {
  it("escapes %, _ and \\ safely", () => {
    expect(escapeLikeWildcards("50% discount")).toBe("50\\% discount");
    expect(escapeLikeWildcards("user_name")).toBe("user\\_name");
    expect(escapeLikeWildcards("c:\\path")).toBe("c:\\\\path");
    expect(escapeLikeWildcards("normal search")).toBe("normal search");
  });
});

describe("validateDisplayName", () => {
  it("requires a display name and enforces max 60 characters", () => {
    expect(validateDisplayName("   ").ok).toBe(false);
    expect(validateDisplayName("").ok).toBe(false);
    expect(validateDisplayName("x".repeat(61)).ok).toBe(false);
    expect(validateDisplayName("x".repeat(60)).ok).toBe(true);
    const trimmed = validateDisplayName(" Sneha Rao ");
    expect(trimmed.ok && trimmed.value).toBe("Sneha Rao");
  });
});

describe("isUuid", () => {
  it("correctly identifies valid and invalid UUIDs", () => {
    expect(isUuid("123e4567-e89b-12d3-a456-426614174000")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid(null)).toBe(false);
    expect(isUuid("")).toBe(false);
  });
});

