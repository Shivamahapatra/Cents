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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-on-surface">Client Settings</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Read-only audit view of client configuration, balance floors, and sharing status.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs text-on-surface-variant font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-primary-soft" />
            <span>Auditor view</span>
          </span>
        </div>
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
