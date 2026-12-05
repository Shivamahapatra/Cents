import { redirect } from "next/navigation";
import { RecurringManager } from "@/components/RecurringManager";
import { currentMonthIST, todayIST } from "@/lib/dates";
import { loadMonthRecurringData, postDueRecurringBillsSafe } from "@/lib/recurringServer";
import { getSession } from "@/lib/session";
import {
  CATEGORY_COLUMNS,
  SETTINGS_COLUMNS,
  type CategoryRow,
  type SettingsRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function RecurringPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const customerId = session.customerId;
  const today = todayIST();
  const currentMonth = currentMonthIST();

  await postDueRecurringBillsSafe(session.supabase);

  const [recurringData, catsRes, methodsRes, settingsRes] = await Promise.all([
    loadMonthRecurringData(session.supabase, customerId, currentMonth),
    session.supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .eq("customer_id", customerId),
    session.supabase
      .from("transactions")
      .select("payment_method")
      .eq("customer_id", customerId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(200),
    session.supabase
      .from("settings")
      .select(SETTINGS_COLUMNS)
      .eq("customer_id", customerId)
      .maybeSingle(),
  ]);

  const categories = (catsRes.data ?? []) as CategoryRow[];
  const settings = (settingsRes.data as unknown as SettingsRow | null) ?? null;

  const seenMethods = new Set<string>();
  for (const row of methodsRes.data ?? []) {
    const val = (row.payment_method as string | null)?.trim();
    if (val) seenMethods.add(val);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-on-surface tracking-tight">
          Recurring Bills
        </h1>
        <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
          Monthly rent, subscriptions, and bills that automatically record on their due day and factor into Net spendable.
        </p>
      </div>

      <RecurringManager
        supported={recurringData.supported}
        initialRules={recurringData.rules}
        postedRuleMonthKeys={recurringData.postedRuleMonthKeys}
        categories={categories}
        paymentMethods={Array.from(seenMethods).slice(0, 30)}
        today={today}
        trackingStartMonth={settings?.tracking_start_month ?? null}
      />
    </div>
  );
}
