import { redirect } from "next/navigation";
import { EntryList } from "@/components/EntryList";
import { MonthNav } from "@/components/MonthNav";
import { currentMonthIST, isValidMonth, monthBounds, monthLabel } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { getSession } from "@/lib/session";
import { INCOME_COLUMNS, type IncomeRow } from "@/lib/types";
import { isUuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ customerId: string }>;
  searchParams: Promise<{ month?: string }>;
}

export default async function AuditorIncomePage({ params, searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const { customerId } = await params;
  if (!isUuid(customerId)) redirect("/customers");

  const sParams = await searchParams;
  const month = sParams.month && isValidMonth(sParams.month) ? sParams.month : currentMonthIST();
  const { start, end } = monthBounds(month);

  const { data, error } = await session.supabase
    .from("income")
    .select(INCOME_COLUMNS)
    .eq("customer_id", customerId)
    .gte("entry_date", start)
    .lt("entry_date", end)
    .is("deleted_at", null)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false });

  const rows = (data ?? []) as unknown as IncomeRow[];
  const total = rows.reduce((sum, r) => sum + r.amount_paise, 0);
  const tds = rows.reduce((sum, r) => sum + r.tds_paise, 0);

  const basePath = `/c/${customerId}/income`;

  return (
    <section aria-labelledby="income-heading">
      <div className="mb-4 flex items-center justify-between">
        <h1 id="income-heading" className="text-xl font-bold">Income</h1>
        <span className="rounded border border-surface-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground-muted">
          Read-only
        </span>
      </div>

      <MonthNav basePath={basePath} month={month} showDeleted={false} canToggleDeleted={false} />

      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-alert-red/60 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          <span aria-hidden="true">⚠ </span>Could not load income. Please refresh.
        </p>
      )}

      {rows.length > 0 && (
        <p className="mb-4 text-sm text-foreground-muted">
          Total this month: <span className="font-semibold text-foreground">{formatRupees(total)}</span>
          {tds > 0 && <> · TDS {formatRupees(tds)}</>}
        </p>
      )}

      {rows.length === 0 && !error ? (
        <div className="rounded-xl border border-surface-border bg-surface p-8 text-center text-sm text-foreground-muted">
          No income logged for {monthLabel(month)}.
        </div>
      ) : (
        <EntryList kind="income" rows={rows} />
      )}
    </section>
  );
}

