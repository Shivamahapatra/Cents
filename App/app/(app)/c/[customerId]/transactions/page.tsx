import { redirect } from "next/navigation";
import { MonthlyEntriesView } from "@/components/MonthlyEntriesView";
import { currentMonthIST, isValidMonth, monthBounds } from "@/lib/dates";
import { loadRecurringLinksForTxIds } from "@/lib/recurringServer";
import { getSession } from "@/lib/session";
import {
  aggregateTransactionsToCategorySpend,
  buildSpendingBreakdown,
} from "@/lib/spendingBreakdown";
import { CATEGORY_COLUMNS, TRANSACTION_COLUMNS, type CategoryRow, type TransactionRow } from "@/lib/types";
import { isUuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ customerId: string }>;
  searchParams: Promise<{ month?: string }>;
}

export default async function AuditorTransactionsPage({ params, searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const { customerId } = await params;
  if (!isUuid(customerId)) redirect("/customers");

  const sParams = await searchParams;
  const month = sParams.month && isValidMonth(sParams.month) ? sParams.month : currentMonthIST();
  const { start, end } = monthBounds(month);

  const [{ data, error }, { data: cats }] = await Promise.all([
    session.supabase
      .from("transactions")
      .select(TRANSACTION_COLUMNS)
      .eq("customer_id", customerId)
      .gte("entry_date", start)
      .lt("entry_date", end)
      .is("deleted_at", null)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false }),
    session.supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .eq("customer_id", customerId),
  ]);

  const rawRows = (data ?? []) as unknown as TransactionRow[];
  const recurringLinks = await loadRecurringLinksForTxIds(
    session.supabase,
    customerId,
    rawRows.map((r) => r.id),
  );
  const rows: TransactionRow[] = rawRows.map((r) => {
    const link = recurringLinks.get(r.id);
    return link ? { ...r, ...link } : r;
  });
  const categories = (cats ?? []) as CategoryRow[];
  const breakdown = buildSpendingBreakdown(
    aggregateTransactionsToCategorySpend(rows),
    categories,
  );

  const basePath = `/c/${customerId}/transactions`;

  return (
    <MonthlyEntriesView
      kind="spend"
      month={month}
      basePath={basePath}
      showDeleted={false}
      canToggleDeleted={false}
      canEdit={false}
      error={Boolean(error)}
      rows={rows}
      categories={categories}
      breakdown={breakdown}
    />
  );
}

