import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { CalendarLendingStrip } from "@/components/CalendarLendingStrip";
import { MonthNav } from "@/components/MonthNav";
import { SpendingCalendar } from "@/components/SpendingCalendar";
import { currentMonthIST, isMonthBeforeTrackingStart, monthBounds, todayIST } from "@/lib/dates";
import { computeMonthLendingFlow } from "@/lib/lendings";
import { loadCustomerLendings } from "@/lib/lendingsServer";
import {
  CUSTOMER_COLUMNS,
  INCOME_COLUMNS,
  SETTINGS_COLUMNS,
  TRANSACTION_COLUMNS,
  type CustomerRow,
  type IncomeRow,
  type MonthDailySpendRow,
  type SettingsRow,
  type TransactionRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ customerId: string }>;
  searchParams: Promise<{ month?: string; deleted?: string }>;
}

export default async function AuditorCalendarPage({ params, searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const { customerId } = await params;

  // 1. Mandatory Customer Lookup: If sharing is off or customer does not exist, return notFound (404)
  // Prevents rendering an empty calendar for unshared customers.
  const { data: customerData } = await session.supabase
    .from("customers")
    .select(CUSTOMER_COLUMNS)
    .eq("id", customerId)
    .eq("share_with_ca", true)
    .maybeSingle();

  const customer = customerData as CustomerRow | null;
  if (!customer) {
    notFound();
  }

  const sParams = await searchParams;
  const currentMonth = currentMonthIST();
  const month =
    typeof sParams?.month === "string" && /^\d{4}-\d{2}$/.test(sParams.month)
      ? sParams.month
      : currentMonth;
  const showDeleted = sParams?.deleted === "1";

  // Month date bounds for entry queries (Asia/Kolkata calendar dates)
  const { start: startDate, end: endDate } = monthBounds(month);

  // 2. Parallel fetch: settings, daily spend aggregate, and entries for this viewed month inside single Promise.all
  let txQuery = session.supabase
    .from("transactions")
    .select(TRANSACTION_COLUMNS)
    .eq("customer_id", customerId)
    .gte("entry_date", startDate)
    .lt("entry_date", endDate)
    .order("entry_date", { ascending: false });

  let incQuery = session.supabase
    .from("income")
    .select(INCOME_COLUMNS)
    .eq("customer_id", customerId)
    .gte("entry_date", startDate)
    .lt("entry_date", endDate)
    .order("entry_date", { ascending: false });

  if (!showDeleted) {
    txQuery = txQuery.is("deleted_at", null);
    incQuery = incQuery.is("deleted_at", null);
  }

  const [settingsRes, dailySpendRes, txRes, incRes, lendingsData] = await Promise.all([
    session.supabase
      .from("settings")
      .select(SETTINGS_COLUMNS)
      .eq("customer_id", customerId)
      .maybeSingle(),
    session.supabase.rpc("month_daily_spend", {
      p_month: `${month}-01`,
      p_customer_id: customerId,
    }),
    txQuery,
    incQuery,
    loadCustomerLendings(session.supabase, customerId),
  ]);

  const settings = (settingsRes.data as unknown as SettingsRow | null) ?? null;
  const dailySpendRows = (dailySpendRes.data ?? []) as MonthDailySpendRow[];
  const transactions = (txRes.data ?? []) as TransactionRow[];
  const income = (incRes.data ?? []) as IncomeRow[];
  const monthLendingFlow = computeMonthLendingFlow(lendingsData.rows, month);

  const trackingStartMonth = settings?.tracking_start_month ?? null;
  const isBeforeTrackingStart = isMonthBeforeTrackingStart(month, trackingStartMonth);

  const basePath = `/c/${customerId}`;

  return (
    <div className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Read-only Auditor Banner */}
      <div className="p-3 rounded-xl bg-surface-container border border-surface-container-highest flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-secondary-emerald" />
          <span className="font-semibold text-on-surface">Auditor View (Read-Only):</span>
          <span className="text-on-surface-variant font-medium">{customer.display_name}</span>
        </div>
        <span className="px-2 py-0.5 rounded bg-surface-container-high text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">
          Read Only
        </span>
      </div>

      {/* Page Title & Month Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-on-surface tracking-tight">
            Spending Calendar
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Client daily spending heatmap, income markers, and entry drill-downs
          </p>
        </div>

        <MonthNav
          basePath={`${basePath}/calendar`}
          month={month}
          showDeleted={showDeleted}
          canToggleDeleted={true}
        />
      </div>

      {/* Calendar & Heatmap */}
      <SpendingCalendar
        dailySpendRows={dailySpendRows}
        trackingStartMonth={trackingStartMonth}
        initialToday={todayIST()}
        month={month}
        basePath={basePath}
        transactions={transactions}
        income={income}
        isBeforeTrackingStart={isBeforeTrackingStart}
      />

      {!isBeforeTrackingStart && (
        <CalendarLendingStrip month={month} flow={monthLendingFlow} basePath={basePath} />
      )}
    </div>
  );
}
