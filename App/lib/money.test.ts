import { describe, expect, it } from "vitest";
import { MAX_PAISE, addRupeesExact, formatRupees, parseRupees, parseRupeesAllowZero } from "@/lib/money";

describe("parseRupees", () => {
  const ok: [string, number][] = [
    ["1,234.5", 123450],
    ["1234.50", 123450],
    ["₹ 500", 50000],
    ["  500  ", 50000],
    ["₹500", 50000],
    ["0.01", 1],
    [".5", 50],
    ["1,00,000", 10000000],
    ["10,00,00,000", MAX_PAISE],
    ["19.99", 1999],
    ["0.1", 10],
  ];
  it.each(ok)("accepts %s", (input, paise) => {
    expect(parseRupees(input)).toEqual({ ok: true, paise });
  });

  const bad = ["", "   ", "0", "0.00", "-5", "-0.50", "1.234", "abc", "1e5", "1E3", "12.3.4", "5.", "1,,000", "5 00", "₹", "+5", "NaN", "10,00,00,000.01", "99999999999999999999"];
  it.each(bad)("rejects %j", (input) => {
    expect(parseRupees(input).ok).toBe(false);
  });

  it("does not suffer floating point drift", () => {
    expect(parseRupees("0.29")).toEqual({ ok: true, paise: 29 });
    expect(parseRupees("1.15")).toEqual({ ok: true, paise: 115 });
  });
});

describe("parseRupeesAllowZero", () => {
  const zeros: string[] = ["0", "0.0", "0.00", "₹0", "₹ 0.00", "  0  "];
  it.each(zeros)("accepts zero %j", (input) => {
    expect(parseRupeesAllowZero(input)).toEqual({ ok: true, paise: 0 });
  });

  it("accepts positive values just like parseRupees", () => {
    expect(parseRupeesAllowZero("500")).toEqual({ ok: true, paise: 50000 });
  });

  const bad = ["", "   ", "-0.01", "-5", "abc", "1.234", "₹"];
  it.each(bad)("rejects invalid input %j", (input) => {
    expect(parseRupeesAllowZero(input).ok).toBe(false);
  });
});

describe("formatRupees", () => {
  const cases: [number | bigint, string][] = [
    [0, "₹0"],
    [100, "₹1"],
    [150, "₹1.50"],
    [5, "₹0.05"],
    [99900, "₹999"],
    [100000, "₹1,000"],
    [10000000, "₹1,00,000"],
    [10000050, "₹1,00,000.50"],
    [123456789, "₹12,34,567.89"],
    [MAX_PAISE, "₹10,00,00,000"],
    [BigInt("123456789012345"), "₹12,34,56,78,90,123.45"],
    [-12345, "-₹123.45"],
  ];
  it.each(cases)("formats %s", (paise, text) => {
    expect(formatRupees(paise)).toBe(text);
  });
});

describe("addRupeesExact", () => {
  it("adds integer rupees without floating point drift on decimal amounts", () => {
    expect(addRupeesExact("100.50", 500)).toBe("600.50");
    expect(addRupeesExact("100.05", 500)).toBe("600.05");
    expect(addRupeesExact("100.29", 100)).toBe("200.29");
  });

  it("adds integer rupees on whole rupee amounts", () => {
    expect(addRupeesExact("100", 500)).toBe("600");
    expect(addRupeesExact("0", 1000)).toBe("1000");
    expect(addRupeesExact("", 500)).toBe("500");
  });

  it("handles commas in input text", () => {
    expect(addRupeesExact("1,000", 500)).toBe("1500");
    expect(addRupeesExact("1,000.50", 500)).toBe("1500.50");
  });
});
