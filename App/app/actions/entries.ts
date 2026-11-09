"use server";

import { revalidatePath } from "next/cache";
import {
  GENERIC_ERROR,
  SIGNED_OUT,
  requireCustomer,
  getSession,
  type ActionResult,
} from "@/lib/session";
import {
  INCOME_COLUMNS,
  TRANSACTION_COLUMNS,
  type CategoryRow,
  type IncomeRow,
  type TransactionRow,
} from "@/lib/types";
import {
  isUuid,
  validateIncome,
  validateTransaction,
  type IncomeInput,
  type TransactionInput,
} from "@/lib/validation";
import { categoryPath } from "@/lib/categories";
import { formatRupees } from "@/lib/money";
import { formatDate, formatDateTimeIST } from "@/lib/dates";

type Table = "income" | "transactions";

const CONFLICT_MESSAGE =
  "This entry was changed somewhere else (or deleted). Reload the latest version before saving.";

function refresh() {
  revalidatePath("/", "layout");
}

/** Maps database errors to short, safe messages. Internals are logged on the server only. */
function dbMessage(error: { code?: string; message?: string; details?: string }): string {
  console.error("db error", error.code, error.message);
  const text = `${error.message ?? ""} ${error.details ?? ""}`;
  if (text.includes("Savings and Emergency Fund are calculated for you")) {
    return "Savings and Emergency Fund are calculated for you, not logged. Choose a spending category.";
  }
  if (text.includes("is left in the emergency fund for that month")) {
    const match = text.match(/Only ₹[0-9.,]+ is left in the emergency fund for that month\.[^.]*/);
    if (match) return match[0];
    return "Only a partial amount is left in the emergency fund for that month. Log the rest as a normal spend.";
  }
  if (error.code === "23514" && text.includes("income_tds_not_more_than_amount")) {
    return "TDS cannot be more than the amount.";
  }
  if (error.code === "42501") return "You do not have permission to do that.";
  return GENERIC_ERROR;
}

// ---------------------------------------------------------------- income

export async function createIncome(input: IncomeInput): Promise<ActionResult<{ id: string }>> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  const v = validateIncome(input);
  if (!v.ok) return { ok: false, error: v.error };

  const { data, error } = await auth.session.supabase
    .from("income")
    .insert({
      ...v.value,
      customer_id: auth.session.customerId,
      created_by: auth.session.user.id,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: error ? dbMessage(error) : GENERIC_ERROR };
  refresh();
  return { ok: true, id: data.id as string };
}

export async function updateIncome(
  id: string,
  loadedUpdatedAt: string,
  input: IncomeInput,
): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (!isUuid(id) || typeof loadedUpdatedAt !== "string") return { ok: false, error: GENERIC_ERROR };
  const v = validateIncome(input);
  if (!v.ok) return { ok: false, error: v.error };

  const { data, error } = await auth.session.supabase
    .from("income")
    .update(v.value)
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .eq("updated_at", loadedUpdatedAt)
    .is("deleted_at", null)
    .select("id");
  if (error) return { ok: false, error: dbMessage(error) };
  if (!data || data.length === 0) return { ok: false, error: CONFLICT_MESSAGE, conflict: true };
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------- transactions

async function categoryIsActive(
  supabase: NonNullable<Awaited<ReturnType<typeof getSession>>>["supabase"],
  categoryId: string,
  customerId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("categories")
    .select("id")
    .eq("id", categoryId)
    .eq("customer_id", customerId)
    .is("deleted_at", null)
    .maybeSingle();
  return Boolean(data);
}

export async function createTransaction(
  input: TransactionInput,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  const v = validateTransaction(input);
  if (!v.ok) return { ok: false, error: v.error };

  if (!(await categoryIsActive(auth.session.supabase, v.value.category_id, auth.session.customerId))) {
    return { ok: false, error: "That category is archived or does not exist. Choose another." };
  }

  const { data, error } = await auth.session.supabase
    .from("transactions")
    .insert({
      ...v.value,
      customer_id: auth.session.customerId,
      created_by: auth.session.user.id,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: error ? dbMessage(error) : GENERIC_ERROR };
  refresh();
  return { ok: true, id: data.id as string };
}

export async function updateTransaction(
  id: string,
  loadedUpdatedAt: string,
  input: TransactionInput,
): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (!isUuid(id) || typeof loadedUpdatedAt !== "string") return { ok: false, error: GENERIC_ERROR };
  const v = validateTransaction(input);
  if (!v.ok) return { ok: false, error: v.error };

  // A category may stay as it is even if archived since; changing to an archived one is refused.
  const { data: current } = await auth.session.supabase
    .from("transactions")
    .select("category_id")
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .maybeSingle();
  if (current && current.category_id !== v.value.category_id) {
    if (!(await categoryIsActive(auth.session.supabase, v.value.category_id, auth.session.customerId))) {
      return { ok: false, error: "That category is archived or does not exist. Choose another." };
    }
  }

  const { data, error } = await auth.session.supabase
    .from("transactions")
    .update(v.value)
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .eq("updated_at", loadedUpdatedAt)
    .is("deleted_at", null)
    .select("id");
  if (error) return { ok: false, error: dbMessage(error) };
  if (!data || data.length === 0) return { ok: false, error: CONFLICT_MESSAGE, conflict: true };
  refresh();
  return { ok: true };
}

// --------------------------------------------------- shared: delete, load

/** Soft delete (deleted=true) or restore (deleted=false). Never a hard delete. */
export async function setEntryDeleted(
  table: Table,
  id: string,
  deleted: boolean,
): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if ((table !== "income" && table !== "transactions") || !isUuid(id)) {
    return { ok: false, error: GENERIC_ERROR };
  }

  const patch = deleted
    ? { deleted_at: new Date().toISOString(), deleted_by: auth.session.user.id }
    : { deleted_at: null, deleted_by: null };

  let query = auth.session.supabase
    .from(table)
    .update(patch)
    .eq("id", id)
    .eq("customer_id", auth.session.customerId);
  query = deleted ? query.is("deleted_at", null) : query.not("deleted_at", "is", null);
  const { data, error } = await query.select("id");
  if (error) return { ok: false, error: dbMessage(error) };
  if (!data || data.length === 0) {
    return {
      ok: false,
      error: deleted ? "This entry is already deleted." : "This entry is not deleted.",
      conflict: true,
    };
  }
  refresh();
  return { ok: true };
}

/** Loads the latest version of one entry (used by "Reload" after an edit conflict). */
export async function getEntry(
  table: Table,
  id: string,
  targetCustomerId?: string,
): Promise<ActionResult<{ income?: IncomeRow; transaction?: TransactionRow }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;
  if ((table !== "income" && table !== "transactions") || !isUuid(id)) {
    return { ok: false, error: GENERIC_ERROR };
  }

  let customerId: string | null = null;
  if (session.role === "customer") {
    customerId = session.customerId;
  } else if (session.role === "auditor") {
    if (!targetCustomerId || !isUuid(targetCustomerId)) {
      return { ok: false, error: "Invalid customer ID." };
    }
    customerId = targetCustomerId;
  }

  if (!customerId) return { ok: false, error: "Customer not identified." };

  if (table === "income") {
    const { data } = await session.supabase
      .from("income")
      .select(INCOME_COLUMNS)
      .eq("id", id)
      .eq("customer_id", customerId)
      .maybeSingle();
    if (!data) return { ok: false, error: "Entry not found." };
    return { ok: true, income: data as unknown as IncomeRow };
  }
  const { data } = await session.supabase
    .from("transactions")
    .select(TRANSACTION_COLUMNS)
    .eq("id", id)
    .eq("customer_id", customerId)
    .maybeSingle();
  if (!data) return { ok: false, error: "Entry not found." };
  return { ok: true, transaction: data as unknown as TransactionRow };
}

// --------------------------------------------------------------- history

export interface HistoryChange {
  field: string;
  from: string;
  to: string;
}
export interface HistoryItem {
  at: string;
  label: string;
  who: string;
  changes: HistoryChange[];
}

const FIELD_LABELS: Record<string, string> = {
  entry_date: "Date",
  amount_paise: "Amount",
  source: "Source",
  client: "Client",
  invoice_number: "Invoice number",
  tds_paise: "TDS",
  note: "Note",
  category_id: "Category",
  payment_method: "Payment method",
  tax_flag: "Tax flag",
  from_emergency: "From emergency fund",
};

/**
 * Returns emergency fund target, used, and remaining paise for a given month (YYYY-MM-01).
 * Can be called by both Customer and Auditor.
 */
export async function getEmergencyFundStatus(
  entryDate: string,
  targetCustomerId?: string,
): Promise<ActionResult<{ targetPaise: number; usedPaise: number; remainingPaise: number }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;

  let customerId: string | null = null;
  if (session.role === "customer") {
    customerId = session.customerId;
  } else if (session.role === "auditor") {
    if (!targetCustomerId || !isUuid(targetCustomerId)) {
      return { ok: false, error: "Invalid customer ID." };
    }
    customerId = targetCustomerId;
  }

  if (!customerId) return { ok: false, error: "Customer not identified." };

  const monthStart = entryDate.slice(0, 7) + "-01";
  const [yearStr, monthStr] = monthStart.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const nextMonth = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;

  const [{ data: settingsData }, { data: txData }] = await Promise.all([
    session.supabase
      .from("settings")
      .select("emergency_target_paise")
      .eq("customer_id", customerId)
      .maybeSingle(),
    session.supabase
      .from("transactions")
      .select("amount_paise")
      .eq("customer_id", customerId)
      .eq("from_emergency", true)
      .is("deleted_at", null)
      .gte("entry_date", monthStart)
      .lt("entry_date", nextMonth),
  ]);

  const targetPaise = Number(settingsData?.emergency_target_paise ?? 50000);
  const usedPaise = (txData ?? []).reduce((acc, t) => acc + Number(t.amount_paise), 0);
  const remainingPaise = Math.max(0, targetPaise - usedPaise);

  return { ok: true, targetPaise, usedPaise, remainingPaise };
}

/** Read-only history from change_log. Actors are shown as roles, never raw ids. */
export async function getHistory(
  table: Table,
  id: string,
  targetCustomerId?: string,
): Promise<ActionResult<{ items: HistoryItem[] }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;
  if ((table !== "income" && table !== "transactions") || !isUuid(id)) {
    return { ok: false, error: GENERIC_ERROR };
  }

  let customerId: string | null = null;
  if (session.role === "customer") {
    customerId = session.customerId;
  } else if (session.role === "auditor" && targetCustomerId && isUuid(targetCustomerId)) {
    customerId = targetCustomerId;
  }

  const { data, error } = await session.supabase
    .from("change_log")
    .select("action, old_row, new_row, actor_id, at")
    .eq("table_name", table)
    .eq("row_id", id)
    .order("at", { ascending: false })
    .limit(100);
  if (error) {
    console.error("history error", error.code, error.message);
    return { ok: false, error: "Could not load history." };
  }

  let categories = new Map<string, CategoryRow>();
  if (table === "transactions") {
    let catQuery = session.supabase
      .from("categories")
      .select("id, parent_id, name, kind, sort_order, deleted_at");
    if (customerId) catQuery = catQuery.eq("customer_id", customerId);
    const { data: cats } = await catQuery;
    categories = new Map(((cats ?? []) as CategoryRow[]).map((c) => [c.id, c]));
  }

  const isCustRole = session.role === "customer";
  const display = (field: string, value: unknown): string => {
    if (value === null || value === undefined || value === "") return "—";
    if (field === "amount_paise" || field === "tds_paise") return formatRupees(Number(value));
    if (field === "entry_date") return formatDate(String(value));
    if (field === "category_id") return categoryPath(String(value), categories);
    if (field === "tax_flag") return String(value).charAt(0).toUpperCase() + String(value).slice(1);
    if (field === "from_emergency") return value ? "Yes" : "No";
    return String(value);
  };

  const items: HistoryItem[] = (data ?? []).map((row) => {
    const oldRow = (row.old_row ?? {}) as Record<string, unknown>;
    const newRow = (row.new_row ?? {}) as Record<string, unknown>;
    let label = "Created";
    const changes: HistoryChange[] = [];

    if (row.action === "SOFT_DELETE") {
      label = "Deleted";
    } else if (row.action === "UPDATE") {
      label = "Edited";
      if (oldRow.deleted_at && !newRow.deleted_at) label = "Restored";
      for (const field of Object.keys(FIELD_LABELS)) {
        if (oldRow[field] !== newRow[field]) {
          changes.push({
            field: FIELD_LABELS[field],
            from: display(field, oldRow[field]),
            to: display(field, newRow[field]),
          });
        }
      }
    }

    const who = !row.actor_id
      ? "System"
      : isCustRole
        ? row.actor_id === session.user.id
          ? "You"
          : "Auditor"
        : row.actor_id === session.user.id
          ? "Auditor"
          : "Customer";

    return { at: formatDateTimeIST(row.at as string), label, who, changes };
  });

  return { ok: true, items };
}
