import { redirect } from "next/navigation";
import { MonthlyEntriesView } from "@/components/MonthlyEntriesView";
import { currentMonthIST, isValidMonth, monthBounds } from "@/lib/dates";
import { loadRecurringLinksForTxIds, postDueRecurringBillsSafe } from "@/lib/recurringServer";
import { getSession } from "@/lib/session";
import {
  aggregateTransactionsToCategorySpend,
  buildSpendingBreakdown,
} from "@/lib/spendingBreakdown";
import { CATEGORY_COLUMNS, TRANSACTION_COLUMNS, type CategoryRow, type TransactionRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; deleted?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const params = await searchParams;
  const month = params.month && isValidMonth(params.month) ? params.month : currentMonthIST();
  const showDeleted = params.deleted === "1";
  const { start, end } = monthBounds(month);

  await postDueRecurringBillsSafe(session.supabase);

  let query = session.supabase
    .from("transactions")
    .select(TRANSACTION_COLUMNS)
    .eq("customer_id", session.customerId)
    .gte("entry_date", start)
    .lt("entry_date", end)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (!showDeleted) query = query.is("deleted_at", null);

  const [{ data, error }, { data: cats }] = await Promise.all([
    query,
    // All categories for this customer, including archived, so old entries keep their category name.
    session.supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .eq("customer_id", session.customerId),
  ]);
  const rawRows = (data ?? []) as unknown as TransactionRow[];
  const recurringLinks = await loadRecurringLinksForTxIds(
    session.supabase,
    session.customerId,
    rawRows.map((r) => r.id),
  );
  const rows: TransactionRow[] = rawRows.map((r) => {
    const link = recurringLinks.get(r.id);
    return link ? { ...r, ...link } : r;
  });
  const categories = (cats ?? []) as CategoryRow[];
  const live = rows.filter((r) => r.deleted_at === null);
  const breakdown = buildSpendingBreakdown(
    aggregateTransactionsToCategorySpend(live),
    categories,
  );

  return (
    <MonthlyEntriesView
      kind="spend"
      month={month}
      basePath="/transactions"
      showDeleted={showDeleted}
      canToggleDeleted={true}
      canEdit={true}
      error={Boolean(error)}
      rows={rows}
      categories={categories}
      breakdown={breakdown}
    />
  );
}
