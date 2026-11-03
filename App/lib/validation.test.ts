import { describe, expect, it } from "vitest";
import { validateCategoryName, validateIncome, validateTransaction } from "@/lib/validation";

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
        note: null,
      },
    });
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

describe("validateCategoryName", () => {
  it("requires a name and limits its length", () => {
    expect(validateCategoryName("   ").ok).toBe(false);
    expect(validateCategoryName("x".repeat(61)).ok).toBe(false);
    expect(validateCategoryName(" Rent ")).toEqual({ ok: true, value: "Rent" });
  });
});

