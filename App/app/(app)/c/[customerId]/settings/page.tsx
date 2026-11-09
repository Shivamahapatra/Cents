import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import {
  checkLedgerEntriesExist,
  getCustomerProfile,
  getExportLogs,
  getSettings,
} from "@/app/actions/settings";
import { isUuid } from "@/lib/validation";
import { SettingsForm } from "@/app/(app)/settings/SettingsForm";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ customerId: string }>;
}

export default async function AuditorCustomerSettingsPage({ params }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const { customerId } = await params;
  if (!isUuid(customerId)) redirect("/customers");

  const [settingsRes, profileRes, entriesRes, logsRes] = await Promise.all([
    getSettings(customerId),
    getCustomerProfile(customerId),
    checkLedgerEntriesExist(customerId),
    getExportLogs(customerId),
  ]);

  const initialSettings = settingsRes.ok ? settingsRes.settings : null;
  const initialCustomer = profileRes.ok ? profileRes.customer : null;
  const hasEntries = entriesRes.ok ? entriesRes.hasEntries : false;
  const initialExportLogs = logsRes.ok ? logsRes.logs : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Customer Settings</h1>
        <p className="text-sm text-foreground-muted">
          Read-only view of customer tracking configurations and balance floors.
        </p>
      </div>

      <SettingsForm
        initialSettings={initialSettings}
        initialCustomer={initialCustomer}
        initialExportLogs={initialExportLogs}
        canEdit={false}
        hasEntries={hasEntries}
      />
    </div>
  );
}
