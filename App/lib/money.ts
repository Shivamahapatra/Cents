// Money helpers. Amounts are integer paise (1 INR = 100 paise). No floating point is used anywhere.

/** Largest amount accepted: ₹10,00,00,000 (10 crore), in paise. */
export const MAX_PAISE = 10_00_00_000 * 100;

export type ParseResult =
  | { ok: true; paise: number }
  | { ok: false; error: string };

/**
 * Parses user text such as "1,234.5", "1234.50", "₹ 500" into integer paise.
 * Rejects empty, negative, zero, more than 2 decimals, non-numeric and scientific notation.
 */
export function parseRupees(input: string): ParseResult {
  return parseRupeesInternal(input, false);
}

/**
 * Parses user text like parseRupees, but accepts zero (0, 0.00, ₹0) as 0 paise.
 * Used for balances, buffers and floors that can be ₹0.
 */
export function parseRupeesAllowZero(input: string): ParseResult {
  return parseRupeesInternal(input, true);
}

function parseRupeesInternal(input: string, allowZero: boolean): ParseResult {
  if (typeof input !== "string") return { ok: false, error: "Enter an amount." };

  let s = input.trim();
  if (s.startsWith("₹")) s = s.slice(1).trim();
  if (s === "") return { ok: false, error: "Enter an amount." };
  if (s.startsWith("-")) return { ok: false, error: "Amount cannot be negative." };
  if (/\s/.test(s)) return { ok: false, error: "Amount has spaces in the middle. Use digits only, like 1,234.50." };

  const parts = s.split(".");
  if (parts.length > 2) return { ok: false, error: "Amount is not a valid number." };
  const [intRaw, fracRaw = ""] = parts;

  // Commas are allowed in the whole-rupee part only.
  if (!/^\d[\d,]*$/.test(intRaw) && !(intRaw === "" && fracRaw !== "")) {
    return { ok: false, error: "Amount is not a valid number." };
  }
  if (/,,|,$/.test(intRaw)) return { ok: false, error: "Amount is not a valid number." };
  if (parts.length === 2 && fracRaw === "") return { ok: false, error: "Amount is not a valid number." };
  if (fracRaw !== "" && !/^\d+$/.test(fracRaw)) return { ok: false, error: "Amount is not a valid number." };
  if (fracRaw.length > 2) return { ok: false, error: "Use at most 2 decimal places." };

  const rupees = BigInt(intRaw.replace(/,/g, "") || "0");
  const frac = BigInt(fracRaw.padEnd(2, "0") || "0");
  const total = rupees * BigInt(100) + frac;

  if (total === BigInt(0) && !allowZero) return { ok: false, error: "Amount must be more than zero." };
  if (total > BigInt(MAX_PAISE)) return { ok: false, error: "Amount is too large (maximum ₹10,00,00,000)." };
  return { ok: true, paise: Number(total) };
}

/** Groups whole rupees the Indian way: 12345678 -> "1,23,45,678". */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) groups.unshift(rest);
  return `${groups.join(",")},${last3}`;
}

/** Formats integer paise as en-IN rupees: ₹1,00,000 or ₹1,00,000.50 (2 decimals unless whole). */
export function formatRupees(paise: number | bigint): string {
  const value = typeof paise === "bigint" ? paise : BigInt(Math.trunc(paise));
  const negative = value < BigInt(0);
  const abs = negative ? -value : value;
  const rupees = (abs / BigInt(100)).toString();
  const rem = Number(abs % BigInt(100));
  const frac = rem === 0 ? "" : `.${rem.toString().padStart(2, "0")}`;
  return `${negative ? "-" : ""}₹${groupIndian(rupees)}${frac}`;
}

/**
 * Adds an exact integer rupee increment to the user's amount text, maintaining exact paise without floating point errors.
 * e.g. addRupeesExact("100.50", 500) -> "600.50"
 * e.g. addRupeesExact("100.05", 500) -> "600.05"
 * e.g. addRupeesExact("", 500) -> "500"
 */
export function addRupeesExact(currentText: string, deltaRupees: number): string {
  const parsed = parseRupeesAllowZero(currentText);
  const currentPaise = parsed.ok ? parsed.paise : 0;
  const deltaPaise = deltaRupees * 100;
  const totalPaise = Math.max(0, currentPaise + deltaPaise);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;

  const hadDecimals = currentText.includes(".") || paise > 0;
  if (hadDecimals) {
    return `${rupees}.${paise.toString().padStart(2, "0")}`;
  }
  return rupees.toString();
}
