import { redirect } from "next/navigation";
import { EntryList } from "@/components/EntryList";
import { MonthNav } from "@/components/MonthNav";
import { SpendingBreakdownCard } from "@/components/SpendingBreakdownCard";
import { currentMonthIST, isValidMonth, monthBounds, monthLabel } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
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
  const total = rows.reduce((sum, r) => sum + r.amount_paise, 0);
  const breakdown = buildSpendingBreakdown(
    aggregateTransactionsToCategorySpend(rows),
    categories,
  );

  const basePath = `/c/${customerId}/transactions`;

  return (
    <section aria-labelledby="spend-heading" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 id="spend-heading" className="text-xl font-bold tracking-tight text-on-surface">Client Outflows</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Outflow vouchers and category allocations for {monthLabel(month)}.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs text-secondary-emerald font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
            <span>Auditor (Read-Only)</span>
          </span>
        </div>
      </div>

      <MonthNav basePath={basePath} month={month} showDeleted={false} canToggleDeleted={false} />

      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-alert-red/60 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          <span aria-hidden="true">⚠ </span>Could not load spending. Please refresh.
        </p>
      )}

      {!error && (
        <SpendingBreakdownCard month={month} breakdown={breakdown} readOnly={true} />
      )}

      {rows.length > 0 && (
        <p className="mb-4 text-sm text-foreground-muted tabular-nums">
          Total this month: <span className="font-semibold text-foreground">{formatRupees(total)}</span>
        </p>
      )}

      {rows.length === 0 && !error ? (
        <div className="rounded-xl border border-surface-border bg-surface p-8 text-center text-sm text-foreground-muted">
          No spending logged for {monthLabel(month)}.
        </div>
      ) : (
        <EntryList kind="spend" rows={rows} categories={categories} />
      )}
    </section>
  );
}

