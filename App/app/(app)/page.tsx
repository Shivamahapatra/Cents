import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { currentMonthIST, shiftMonth, todayIST } from "@/lib/dates";
import { computeMonthGoalsProgress, resolveEffectiveGoalsForMonth } from "@/lib/goals";
import { buildSpendingBreakdown } from "@/lib/spendingBreakdown";
import {
  CATEGORY_COLUMNS,
  GOAL_COLUMNS,
  SETTINGS_COLUMNS,
  type BalanceSummaryRow,
  type CategoryRow,
  type GoalRow,
  type MonthCategorySpendRow,
  type SettingsRow,
} from "@/lib/types";
import { DashboardView } from "./DashboardView";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ month?: string }>;
}

export default async function DashboardPage({ searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const params = await searchParams;
  const currentMonth = currentMonthIST();
  const month =
    typeof params?.month === "string" && /^\d{4}-\d{2}$/.test(params.month)
      ? params.month
      : currentMonth;

  const [summaryRes, settingsRes, catsRes, goalsRes, spendRes] = await Promise.all([
    session.supabase.rpc("balance_summary", { p_month: `${month}-01` }),
    session.supabase
      .from("settings")
      .select(SETTINGS_COLUMNS)
      .eq("customer_id", session.customerId)
      .maybeSingle(),
    session.supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .eq("customer_id", session.customerId),
    session.supabase
      .from("goals")
      .select(GOAL_COLUMNS)
      .eq("customer_id", session.customerId)
      .is("deleted_at", null),
    session.supabase.rpc("month_category_spend", { p_month: `${month}-01` }),
  ]);

  const summary = (summaryRes.data?.[0] as BalanceSummaryRow | undefined) ?? null;
  const settings = (settingsRes.data as unknown as SettingsRow | null) ?? null;
  const categories = (catsRes.data ?? []) as CategoryRow[];
  const goals = (goalsRes.data ?? []) as GoalRow[];
  const spendRows = (spendRes.data ?? []) as MonthCategorySpendRow[];

  const nextMonth = shiftMonth(currentMonth, 1);
  const goalItems = summary
    ? computeMonthGoalsProgress({
        goals,
        categories,
        spendRows,
        month,
        currentMonth,
      })
    : [];
  const scheduledNextMonthCount = resolveEffectiveGoalsForMonth(
    goals,
    categories,
    nextMonth,
  ).size;
  const spendingBreakdown = summary ? buildSpendingBreakdown(spendRows, categories) : null;

  return (
    <DashboardView
      month={month}
      initialToday={todayIST()}
      summary={summary}
      settings={settings}
      goalItems={goalItems}
      spendingBreakdown={spendingBreakdown}
      nextMonth={nextMonth}
      scheduledNextMonthCount={scheduledNextMonthCount}
    />
  );
}
