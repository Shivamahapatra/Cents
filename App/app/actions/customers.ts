"use server";

import { GENERIC_ERROR, SIGNED_OUT, getSession, requireAuditor, type ActionResult } from "@/lib/session";
import { CUSTOMER_COLUMNS, type CustomerRow } from "@/lib/types";
import { isUuid } from "@/lib/validation";

/**
 * Returns the list of customers who have enabled share_with_ca.
 * Auditor only.
 * RLS automatically ensures only share_with_ca = true customers are returned.
 */
export async function getSharedCustomers(): Promise<
  ActionResult<{ customers: Pick<CustomerRow, "id" | "display_name">[] }>
> {
  const auth = await requireAuditor();
  if ("fail" in auth) return auth.fail;

  const { data, error } = await auth.session.supabase
    .from("customers")
    .select("id, display_name")
    .order("display_name", { ascending: true });

  if (error) {
    console.error("getSharedCustomers error", error.message);
    return { ok: false, error: GENERIC_ERROR };
  }

  return { ok: true, customers: (data ?? []) as Pick<CustomerRow, "id" | "display_name">[] };
}

/**
 * Returns a specific customer's details if accessible.
 * Auditor or the customer themselves.
 */
export async function getCustomer(
  customerId: string,
): Promise<ActionResult<{ customer: CustomerRow }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;
  if (!isUuid(customerId)) {
    return {
      ok: false,
      error: "This customer ledger is either not shared with you or does not exist.",
    };
  }

  // If customer, only allow fetching their own profile
  if (session.role === "customer" && session.customerId !== customerId) {
    return {
      ok: false,
      error: "This customer ledger is either not shared with you or does not exist.",
    };
  }

  const { data, error } = await session.supabase
    .from("customers")
    .select(CUSTOMER_COLUMNS)
    .eq("id", customerId)
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      error: "This customer ledger is either not shared with you or does not exist.",
    };
  }

  return { ok: true, customer: data as unknown as CustomerRow };
}

