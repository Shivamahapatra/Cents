import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { currentMonthIST } from "@/lib/dates";
import { SETTINGS_COLUMNS, type BalanceSummaryRow, type SettingsRow } from "@/lib/types";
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
  const month =
    typeof params?.month === "string" && /^\d{4}-\d{2}$/.test(params.month)
      ? params.month
      : currentMonthIST();

  const [summaryRes, settingsRes] = await Promise.all([
    session.supabase.rpc("balance_summary", { p_month: `${month}-01` }),
    session.supabase
      .from("settings")
      .select(SETTINGS_COLUMNS)
      .eq("customer_id", session.customerId)
      .maybeSingle(),
  ]);

  const summary = (summaryRes.data?.[0] as BalanceSummaryRow | undefined) ?? null;
  const settings = (settingsRes.data as unknown as SettingsRow | null) ?? null;

  return <DashboardView month={month} summary={summary} settings={settings} />;
}
