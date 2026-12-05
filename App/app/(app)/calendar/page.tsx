import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { SpendingCalendar } from "@/components/SpendingCalendar";
import { currentMonthIST, isMonthBeforeTrackingStart, monthBounds, todayIST } from "@/lib/dates";
import { computeMonthLendingFlow } from "@/lib/lendings";
import { loadCustomerLendings } from "@/lib/lendingsServer";
import { postDueRecurringBillsSafe } from "@/lib/recurringServer";
import {
  INCOME_COLUMNS,
  SETTINGS_COLUMNS,
  TRANSACTION_COLUMNS,
  type IncomeRow,
  type MonthDailySpendRow,
  type SettingsRow,
  type TransactionRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ month?: string; deleted?: string }>;
}

export default async function CalendarPage({ searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const customerId = session.customerId;
  const params = await searchParams;
  const currentMonth = currentMonthIST();
  const month =
    typeof params?.month === "string" && /^\d{4}-\d{2}$/.test(params.month)
      ? params.month
      : currentMonth;
  const showDeleted = params?.deleted === "1";

  // Month date bounds for entry queries (Asia/Kolkata calendar dates)
  const { start: startDate, end: endDate } = monthBounds(month);

  await postDueRecurringBillsSafe(session.supabase);

  // Parallel fetch: settings, daily spend aggregate, and entries for this month inside single Promise.all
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
    session.supabase.rpc("month_daily_spend", { p_month: `${month}-01` }),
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

  return (
    <SpendingCalendar
      dailySpendRows={dailySpendRows}
      trackingStartMonth={trackingStartMonth}
      initialToday={todayIST()}
      month={month}
      basePath=""
      transactions={transactions}
      income={income}
      isBeforeTrackingStart={isBeforeTrackingStart}
      showDeleted={showDeleted}
      lendingFlow={monthLendingFlow}
    />
  );
}
