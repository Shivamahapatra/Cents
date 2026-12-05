import { notFound, redirect } from "next/navigation";
import { getCustomer } from "@/app/actions/customers";
import { LendingsManager } from "@/components/LendingsManager";
import { todayIST } from "@/lib/dates";
import { loadCustomerLendings } from "@/lib/lendingsServer";
import { getSession } from "@/lib/session";
import { SETTINGS_COLUMNS, type SettingsRow } from "@/lib/types";
import { isUuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ customerId: string }>;
}

export default async function AuditorLendingsPage({ params }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const { customerId } = await params;
  if (!isUuid(customerId)) redirect("/customers");

  const custRes = await getCustomer(customerId);
  if (!custRes.ok || !custRes.customer) {
    notFound();
  }

  const today = todayIST();
  const [lendingsData, settingsRes] = await Promise.all([
    loadCustomerLendings(session.supabase, customerId),
    session.supabase
      .from("settings")
      .select(SETTINGS_COLUMNS)
      .eq("customer_id", customerId)
      .maybeSingle(),
  ]);
  const settings = (settingsRes.data as unknown as SettingsRow | null) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-on-surface">
            Lendings &amp; Borrowings
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Client receivables and payables tracked separately from spending and income.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs text-secondary-emerald font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
            <span>Auditor (Read-Only)</span>
          </span>
        </div>
      </div>

      <LendingsManager
        supported={lendingsData.supported}
        initialRows={lendingsData.rows}
        today={today}
        trackingStartMonth={settings?.tracking_start_month ?? null}
        balanceSummary={null}
        readOnly={true}
      />
    </div>
  );
}
