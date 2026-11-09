/**
 * Pure utilities for export formatting, formula injection defense, and filename sanitization.
 */

export const EXPORT_LIMITS = {
  maxRowsPerSheet: 10000,
};

export type ExportRole = "customer" | "auditor";

export interface LogExportDecision {
  deliverFile: boolean;
  warningHeader: string | null;
  errorMessage: string | null;
  httpStatus?: number;
}

/**
 * Determines whether to deliver an export file when the database log_export RPC fails.
 * - For an AUDITOR export: the file must NOT be delivered because the customer's export log
 *   is an immutable transparency promise. Return a friendly error instead.
 * - For a CUSTOMER's OWN export: still deliver the file so their self-service data access
 *   is not blocked, but surface an audit warning header.
 */
export function decideExportDeliveryOnLogFailure(role: ExportRole): LogExportDecision {
  if (role === "auditor") {
    return {
      deliverFile: false,
      warningHeader: null,
      errorMessage:
        "Export cancelled: could not record this audit export in the customer's activity log. Please try again.",
      httpStatus: 500,
    };
  }

  return {
    deliverFile: true,
    warningHeader: "Export completed, but could not record an entry in your export history log.",
    errorMessage: null,
    httpStatus: 200,
  };
}

/**
 * Converts integer paise into an exact 2-decimal rupee number without floating-point math.
 * Example: 12345 paise -> 123.45.
 */
export function paiseToRupeeDecimal(paise: number | bigint): number {
  const p = typeof paise === "bigint" ? Number(paise) : paise;
  if (!Number.isFinite(p) || p === 0) return 0;
  const isNegative = p < 0;
  const abs = Math.abs(Math.round(p));
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const numStr = `${isNegative ? "-" : ""}${whole}.${String(frac).padStart(2, "0")}`;
  return Number(numStr);
}

/**
 * Formula injection mitigation:
 * Any cell value starting with =, +, -, @, tab (\t), or carriage return (\r)
 * is prefixed with a single quote (') so that spreadsheet processors treat
 * it as literal text and never evaluate it as a formula or shell execution trigger.
 */
export function sanitizeFormulaText(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  const str = String(raw);
  if (str.length === 0) return "";
  const first = str[0];
  if (first === "=" || first === "+" || first === "-" || first === "@" || first === "\t" || first === "\r") {
    return "'" + str;
  }
  return str;
}

/**
 * Sanitizes a customer display name or label for safe use in file download names.
 * Removes path characters, control characters, and limits length.
 */
export function sanitizeFileName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "Customer";
  const clean = trimmed
    .replace(/[\\/:\*\?"<>\|\s]+/g, "_")
    .replace(/[^a-zA-Z0-9_\-\.]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return clean.slice(0, 40) || "Customer";
}
