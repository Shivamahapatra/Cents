import { describe, expect, it } from "vitest";
import {
  EXPORT_LIMITS,
  paiseToRupeeDecimal,
  sanitizeFileName,
  sanitizeFormulaText,
} from "@/lib/exportUtils";

describe("paiseToRupeeDecimal", () => {
  it("converts paise to exact 2-decimal rupee numbers", () => {
    expect(paiseToRupeeDecimal(0)).toBe(0);
    expect(paiseToRupeeDecimal(100)).toBe(1);
    expect(paiseToRupeeDecimal(150)).toBe(1.5);
    expect(paiseToRupeeDecimal(12345)).toBe(123.45);
    expect(paiseToRupeeDecimal(50)).toBe(0.5);
    expect(paiseToRupeeDecimal(5)).toBe(0.05);
    expect(paiseToRupeeDecimal(10000000)).toBe(100000);
  });

  it("handles negative paise correctly", () => {
    expect(paiseToRupeeDecimal(-12345)).toBe(-123.45);
    expect(paiseToRupeeDecimal(-50)).toBe(-0.5);
  });

  it("handles BigInt paise inputs", () => {
    expect(paiseToRupeeDecimal(BigInt(50000))).toBe(500);
    expect(paiseToRupeeDecimal(BigInt(99))).toBe(0.99);
  });
});

describe("sanitizeFormulaText (Formula Injection Mitigation)", () => {
  it("prefixes dangerous formula trigger characters with a single quote", () => {
    expect(sanitizeFormulaText("=1+1")).toBe("'=1+1");
    expect(sanitizeFormulaText("=SUM(A1:A10)")).toBe("'=SUM(A1:A10)");
    expect(sanitizeFormulaText("+100")).toBe("'+100");
    expect(sanitizeFormulaText("-50")).toBe("'-50");
    expect(sanitizeFormulaText("@cmd")).toBe("'@cmd");
    expect(sanitizeFormulaText("\tTabSeparated")).toBe("'\tTabSeparated");
    expect(sanitizeFormulaText("\rCarriageReturn")).toBe("'\rCarriageReturn");
  });

  it("leaves safe plain text untouched", () => {
    expect(sanitizeFormulaText("Groceries from supermarket")).toBe("Groceries from supermarket");
    expect(sanitizeFormulaText("Salary for October")).toBe("Salary for October");
    expect(sanitizeFormulaText("Client: Acme Corp")).toBe("Client: Acme Corp");
    expect(sanitizeFormulaText("100 dollars")).toBe("100 dollars");
  });

  it("handles null, undefined and empty values safely", () => {
    expect(sanitizeFormulaText(null)).toBe("");
    expect(sanitizeFormulaText(undefined)).toBe("");
    expect(sanitizeFormulaText("")).toBe("");
  });
});

describe("sanitizeFileName", () => {
  it("strips path characters, control characters, and spaces", () => {
    expect(sanitizeFileName("Sneha Rao")).toBe("Sneha_Rao");
    expect(sanitizeFileName("../../etc/passwd")).toBe(".._.._etc_passwd");
    expect(sanitizeFileName("Customer: John Doe <test>")).toBe("Customer_John_Doe_test");
    expect(sanitizeFileName("  Arjun  ")).toBe("Arjun");
  });

  it("falls back to default if name is empty", () => {
    expect(sanitizeFileName("   ")).toBe("Customer");
    expect(sanitizeFileName("///")).toBe("Customer");
  });
});

describe("EXPORT_LIMITS", () => {
  it("defines sensible maxRowsPerSheet limit", () => {
    expect(EXPORT_LIMITS.maxRowsPerSheet).toBe(10000);
  });
});
