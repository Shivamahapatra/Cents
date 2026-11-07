import { isValidDate } from "@/lib/dates";
import { LIMITS, type TaxFlag } from "@/lib/types";
import { parseRupees, parseRupeesAllowZero } from "@/lib/money";

export type Validated<T> = { ok: true; value: T } | { ok: false; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Strips control characters (keeps normal text, including tabs/newlines collapsed to spaces).
const CONTROL_RE = /[\u0000-\u001f\u007f]+/g;
const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])(-01)?$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/** Trims, removes control characters and enforces a max length. Empty optional text becomes null. */
export function cleanText(
  raw: unknown,
  max: number,
  label: string,
  required: boolean,
): Validated<string | null> {
  const text = (typeof raw === "string" ? raw : "").replace(CONTROL_RE, " ").trim();
  if (text === "") {
    return required ? { ok: false, error: `${label} is required.` } : { ok: true, value: null };
  }
  if (text.length > max) return { ok: false, error: `${label} must be ${max} characters or fewer.` };
  return { ok: true, value: text };
}

export function validateDate(raw: unknown): Validated<string> {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!isValidDate(value)) return { ok: false, error: "Enter a valid date." };
  const year = Number(value.slice(0, 4));
  if (year < 2000 || year > 2100) return { ok: false, error: "Date must be between 2000 and 2100." };
  return { ok: true, value };
}

export interface IncomeInput {
  entry_date: string;
  amount: string;
  source: string;
  client: string;
  invoice_number: string;
  tds: string;
  tax_flag?: string;
  note: string;
}

export interface IncomeValues {
  entry_date: string;
  amount_paise: number;
  source: string;
  client: string | null;
  invoice_number: string | null;
  tds_paise: number;
  tax_flag: TaxFlag;
  note: string | null;
}

export function validateIncome(input: IncomeInput): Validated<IncomeValues> {
  const date = validateDate(input?.entry_date);
  if (!date.ok) return date;

  const amount = parseRupees(input.amount ?? "");
  if (!amount.ok) return { ok: false, error: amount.error };

  const source = cleanText(input.source, LIMITS.source, "Source", true);
  if (!source.ok) return source;
  const client = cleanText(input.client, LIMITS.client, "Client", false);
  if (!client.ok) return client;
  const invoice = cleanText(input.invoice_number, LIMITS.invoice, "Invoice number", false);
  if (!invoice.ok) return invoice;
  const note = cleanText(input.note, LIMITS.note, "Note", false);
  if (!note.ok) return note;

  const flag = input?.tax_flag;
  let taxFlag: TaxFlag = "unsure";
  if (flag && flag !== "") {
    if (flag !== "personal" && flag !== "business" && flag !== "unsure") {
      return { ok: false, error: "Choose a tax flag." };
    }
    taxFlag = flag;
  }

  let tdsPaise = 0;
  const tdsText = (input.tds ?? "").trim();
  if (tdsText !== "" && tdsText !== "0") {
    const tds = parseRupees(tdsText);
    if (!tds.ok) return { ok: false, error: `TDS: ${tds.error}` };
    tdsPaise = tds.paise;
  }
  if (tdsPaise > amount.paise) return { ok: false, error: "TDS cannot be more than the amount." };

  return {
    ok: true,
    value: {
      entry_date: date.value,
      amount_paise: amount.paise,
      source: source.value as string,
      client: client.value,
      invoice_number: invoice.value,
      tds_paise: tdsPaise,
      tax_flag: taxFlag,
      note: note.value,
    },
  };
}

export interface TransactionInput {
  entry_date: string;
  amount: string;
  category_id: string;
  note: string;
  payment_method: string;
  tax_flag: string;
  from_emergency?: boolean;
}

export interface TransactionValues {
  entry_date: string;
  amount_paise: number;
  category_id: string;
  note: string | null;
  payment_method: string | null;
  tax_flag: TaxFlag;
  from_emergency: boolean;
}

export function validateTransaction(input: TransactionInput): Validated<TransactionValues> {
  const date = validateDate(input?.entry_date);
  if (!date.ok) return date;

  const amount = parseRupees(input.amount ?? "");
  if (!amount.ok) return { ok: false, error: amount.error };

  if (!isUuid(input.category_id)) return { ok: false, error: "Choose a category." };

  const note = cleanText(input.note, LIMITS.note, "Note", false);
  if (!note.ok) return note;
  const method = cleanText(input.payment_method, LIMITS.paymentMethod, "Payment method", false);
  if (!method.ok) return method;

  const flag = input.tax_flag;
  if (flag !== "personal" && flag !== "business" && flag !== "unsure") {
    return { ok: false, error: "Choose a tax flag." };
  }

  return {
    ok: true,
    value: {
      entry_date: date.value,
      amount_paise: amount.paise,
      category_id: input.category_id,
      note: note.value,
      payment_method: method.value,
      tax_flag: flag,
      from_emergency: Boolean(input.from_emergency),
    },
  };
}

export function validateCategoryName(raw: unknown): Validated<string> {
  const name = cleanText(raw, LIMITS.categoryName, "Name", true);
  if (!name.ok) return name;
  return { ok: true, value: name.value as string };
}

export function validateDisplayName(raw: unknown): Validated<string> {
  const name = cleanText(raw, LIMITS.displayName, "Display name", true);
  if (!name.ok) return name;
  return { ok: true, value: name.value as string };
}

export interface SettingsInput {
  opening_balance: string;
  balance_floor: string;
  warning_buffer: string;
  emergency_target: string;
  floor_basis: string;
  tracking_start_month: string;
}

export interface SettingsValues {
  opening_balance_paise: number;
  balance_floor_paise: number;
  warning_buffer_paise: number;
  emergency_target_paise: number;
  floor_basis: "total" | "usable";
  tracking_start_month: string | null;
}

export function validateSettings(input: SettingsInput): Validated<SettingsValues> {
  const opening = parseRupeesAllowZero(input?.opening_balance ?? "");
  if (!opening.ok) return { ok: false, error: `Opening balance: ${opening.error}` };

  const floor = parseRupeesAllowZero(input?.balance_floor ?? "");
  if (!floor.ok) return { ok: false, error: `Balance floor: ${floor.error}` };

  const buffer = parseRupeesAllowZero(input?.warning_buffer ?? "");
  if (!buffer.ok) return { ok: false, error: `Warning buffer: ${buffer.error}` };

  const target = parseRupeesAllowZero(input?.emergency_target ?? "");
  if (!target.ok) return { ok: false, error: `Emergency fund target: ${target.error}` };

  const basis = input?.floor_basis;
  if (basis !== "total" && basis !== "usable") {
    return { ok: false, error: "Floor basis must be either 'total' or 'usable'." };
  }

  let startMonth: string | null = null;
  const rawMonth = (input?.tracking_start_month ?? "").trim();
  if (rawMonth !== "") {
    const match = rawMonth.match(MONTH_RE);
    if (!match) {
      return { ok: false, error: "Tracking start month must be in YYYY-MM format." };
    }
    const year = Number(match[1]);
    if (year < 2000 || year > 2100) {
      return { ok: false, error: "Tracking start year must be between 2000 and 2100." };
    }
    startMonth = `${match[1]}-${match[2]}-01`;
  }

  return {
    ok: true,
    value: {
      opening_balance_paise: opening.paise,
      balance_floor_paise: floor.paise,
      warning_buffer_paise: buffer.paise,
      emergency_target_paise: target.paise,
      floor_basis: basis,
      tracking_start_month: startMonth,
    },
  };
}

export function validateNoteBody(raw: unknown): Validated<string> {
  const body = cleanText(raw, LIMITS.noteBody, "Note body", true);
  if (!body.ok) return body;
  return { ok: true, value: body.value as string };
}

/** Escapes Postgres LIKE / ILIKE wildcards (% and _) safely. */
export function escapeLikeWildcards(input: string): string {
  return input.replace(/[%_\\]/g, "\\$&");
}

