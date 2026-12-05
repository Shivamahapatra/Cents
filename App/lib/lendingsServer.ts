import type { SupabaseClient } from "@supabase/supabase-js";
import { LENDING_COLUMNS, type LendingRow } from "@/lib/types";

interface DbErrorLike {
  code?: string;
  message?: string;
}

/**
 * True when Supabase/Postgres indicates migration 00019 (public.lendings table)
 * has not been applied yet, keeping the app working safely beforehand.
 */
export function isMissingLendingsSchemaError(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false;
  if (
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "PGRST204" ||
    error.code === "PGRST205"
  ) {
    return true;
  }
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("lendings") || msg.includes("does not exist");
}

/**
 * Loads non-deleted lendings & borrowings for `customerId`, falling back silently
 * if migration 00019 has not been applied yet.
 */
export async function loadCustomerLendings(
  supabase: SupabaseClient,
  customerId: string,
  options?: { includeDeleted?: boolean },
): Promise<{ supported: boolean; rows: LendingRow[] }> {
  let query = supabase
    .from("lendings")
    .select(LENDING_COLUMNS)
    .eq("customer_id", customerId)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (!options?.includeDeleted) {
    query = query.is("deleted_at", null);
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingLendingsSchemaError(error)) {
      return { supported: false, rows: [] };
    }
    console.error("loadCustomerLendings error", error.code ?? error.message);
    return { supported: true, rows: [] };
  }

  return {
    supported: true,
    rows: (data ?? []) as LendingRow[],
  };
}
