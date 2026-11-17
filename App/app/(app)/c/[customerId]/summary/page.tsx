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
import { isUuid } from "@/lib/validation";
import { SummaryView } from "@/app/(app)/summary/SummaryView";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ customerId: string }>;
  searchParams: Promise<{
    fy?: string;
    from?: string;
    to?: string;
  }>;
}

export default async function AuditorSummaryPage({ params, searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const { customerId } = await params;
  if (!isUuid(customerId)) redirect("/customers");

  const sParams = await searchParams;

  // 1. Resolve Financial Years and Date Range from parameters
  const currentFy = fyOf(new Date()).code;
  const selectedFy = sParams?.fy && /^\d{4}-\d{2}$/.test(sParams.fy) ? sParams.fy : currentFy;

  let startDate: string;
  let endDate: string;
  if (sParams?.from && sParams?.to && isValidDate(sParams.from) && isValidDate(sParams.to)) {
    startDate = sParams.from;
    endDate = sParams.to;
  } else {
    const bounds = fyBounds(selectedFy);
    startDate = bounds.start;
    endDate = bounds.end;
  }

  // 2. Concurrently fetch settings, categories, and period_totals RPC in one database roundtrip
  const [settingsRes, catsRes, totalsRes] = await Promise.all([
    session.supabase
      .from("settings")
      .select(SETTINGS_COLUMNS)
      .eq("customer_id", customerId)
      .maybeSingle(),
    session.supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .eq("customer_id", customerId),
    session.supabase.rpc("period_totals", {
      p_from: startDate,
      p_to: endDate,
      p_customer_id: customerId,
    }),
  ]);

  const settings = (settingsRes.data as unknown as SettingsRow | null) ?? null;
  const categories = (catsRes.data ?? []) as CategoryRow[];
  const fys = listFys(settings?.tracking_start_month ?? null);

  if (totalsRes.error) {
    console.error("period_totals rpc error (auditor)", totalsRes.error.message);
  }

  const rows = (totalsRes.data ?? []) as unknown as PeriodTotalRow[];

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
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs text-secondary-emerald font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
            <span>Auditor (Read-Only)</span>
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
        basePath={`/c/${customerId}/summary`}
        ledgerBasePath={`/c/${customerId}/ledger`}
      />
    </div>
  );
}
