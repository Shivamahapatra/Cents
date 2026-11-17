import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { fyBounds, fyOf, listFys } from "@/lib/financialYear";
import {
  CATEGORY_COLUMNS,
  SETTINGS_COLUMNS,
  type CategoryRow,
  type PeriodTotalRow,
  type SettingsRow,
} from "@/lib/types";
import { isValidDate } from "@/lib/dates";
import { SummaryView } from "./SummaryView";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{
    fy?: string;
    from?: string;
    to?: string;
  }>;
}

export default async function SummaryPage({ searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const customerId = session.customerId;
  const params = await searchParams;

  // 1. Settings & Categories scoped to customer
  const [settingsRes, catsRes] = await Promise.all([
    session.supabase
      .from("settings")
      .select(SETTINGS_COLUMNS)
      .eq("customer_id", customerId)
      .maybeSingle(),
    session.supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .eq("customer_id", customerId),
  ]);

  const settings = (settingsRes.data as unknown as SettingsRow | null) ?? null;
  const categories = (catsRes.data ?? []) as CategoryRow[];

  // 2. Resolve Financial Years and Date Range
  const fys = listFys(settings?.tracking_start_month ?? null);
  const currentFy = fyOf(new Date()).code;
  const selectedFy = params?.fy && /^\d{4}-\d{2}$/.test(params.fy) ? params.fy : currentFy;

  let startDate: string;
  let endDate: string;
  if (params?.from && params?.to && isValidDate(params.from) && isValidDate(params.to)) {
    startDate = params.from;
    endDate = params.to;
  } else {
    const bounds = fyBounds(selectedFy);
    startDate = bounds.start;
    endDate = bounds.end;
  }

  // 3. Call database function period_totals (both dates inclusive, customer omits p_customer_id)
  const { data, error } = await session.supabase.rpc("period_totals", {
    p_from: startDate,
    p_to: endDate,
  });

  if (error) {
    console.error("period_totals rpc error", error.message);
  }

  const rows = (data ?? []) as unknown as PeriodTotalRow[];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-on-surface">Financial Year & Period Summary</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Aggregated inflows, TDS deductions, and outflows classified by business and personal tax flags.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs text-on-surface-variant font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
            <span>Private ledger</span>
          </span>
        </div>
      </div>

      <SummaryView
        rows={rows}
        startDate={startDate}
        endDate={endDate}
        selectedFy={selectedFy}
        fys={fys}
        categories={categories}
        basePath="/summary"
        ledgerBasePath="/ledger"
      />
    </div>
  );
}
