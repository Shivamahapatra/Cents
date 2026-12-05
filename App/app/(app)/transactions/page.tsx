import { redirect } from "next/navigation";
import { EntryList } from "@/components/EntryList";
import { MonthNav } from "@/components/MonthNav";
import { SpendingBreakdownCard } from "@/components/SpendingBreakdownCard";
import { currentMonthIST, isValidMonth, monthBounds, monthLabel } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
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
  const total = live.reduce((sum, r) => sum + r.amount_paise, 0);
  const breakdown = buildSpendingBreakdown(
    aggregateTransactionsToCategorySpend(live),
    categories,
  );

  return (
    <section aria-labelledby="spend-heading">
      <h1 id="spend-heading" className="mb-4 text-xl font-bold">Spending</h1>
      <MonthNav basePath="/transactions" month={month} showDeleted={showDeleted} canToggleDeleted={true} />

      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-alert-red/60 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          <span aria-hidden="true">⚠ </span>Could not load spending. Please refresh.
        </p>
      )}

      {!error && (
        <SpendingBreakdownCard month={month} breakdown={breakdown} className="mb-6" />
      )}

      {live.length > 0 && (
        <p className="mb-4 text-sm text-foreground-muted tabular-nums">
          Total this month: <span className="font-semibold text-foreground">{formatRupees(total)}</span>
        </p>
      )}

      {rows.length === 0 && !error ? (
        <div className="rounded-xl border border-surface-border bg-surface p-8 text-center text-sm text-foreground-muted">
          No spending logged for {monthLabel(month)}. Use the + button to add one.
        </div>
      ) : (
        <EntryList kind="spend" rows={rows} categories={categories} />
      )}
    </section>
  );
}
