import { redirect } from "next/navigation";
import { LendingsManager } from "@/components/LendingsManager";
import { currentMonthIST, todayIST } from "@/lib/dates";
import { loadCustomerLendings } from "@/lib/lendingsServer";
import { getSession } from "@/lib/session";
import {
  SETTINGS_COLUMNS,
  type BalanceSummaryRow,
  type SettingsRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function LendingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const customerId = session.customerId;
  const today = todayIST();
  const currentMonth = currentMonthIST();

  const [lendingsData, settingsRes, summaryRes] = await Promise.all([
    loadCustomerLendings(session.supabase, customerId),
    session.supabase
      .from("settings")
      .select(SETTINGS_COLUMNS)
      .eq("customer_id", customerId)
      .maybeSingle(),
    session.supabase.rpc("balance_summary", { p_month: `${currentMonth}-01` }),
  ]);

  const settings = (settingsRes.data as unknown as SettingsRow | null) ?? null;
  const balanceSummary = (summaryRes.data?.[0] as BalanceSummaryRow | undefined) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-on-surface tracking-tight">
          Lendings &amp; Borrowings
        </h1>
        <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
          Track money you lent out or borrowed. Affects your balance directly without altering spending or income.
        </p>
      </div>

      <LendingsManager
        supported={lendingsData.supported}
        initialRows={lendingsData.rows}
        today={today}
        trackingStartMonth={settings?.tracking_start_month ?? null}
        balanceSummary={balanceSummary}
      />
    </div>
  );
}
