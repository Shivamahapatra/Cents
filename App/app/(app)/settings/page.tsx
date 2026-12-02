import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import {
  checkLedgerEntriesExist,
  getCustomerProfile,
  getExportLogs,
  getSettings,
} from "@/app/actions/settings";
import { SettingsForm } from "./SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const [settingsRes, profileRes, entriesRes, logsRes] = await Promise.all([
    getSettings(),
    getCustomerProfile(),
    checkLedgerEntriesExist(),
    getExportLogs(),
  ]);

  const initialSettings = settingsRes.ok ? settingsRes.settings : null;
  const initialCustomer = profileRes.ok ? profileRes.customer : null;
  const hasEntries = entriesRes.ok ? entriesRes.hasEntries : false;
  const initialExportLogs = logsRes.ok ? logsRes.logs : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-on-surface">Settings & Preferences</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Manage your ledger profile, CA access, safety balance floors, and export your records.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs text-on-surface-variant font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
            <span>Private ledger</span>
          </span>
        </div>
      </div>

      <SettingsForm
        initialSettings={initialSettings}
        initialCustomer={initialCustomer}
        initialExportLogs={initialExportLogs}
        canEdit={true}
        isDemo={session.isDemo}
        hasEntries={hasEntries}
      />
    </div>
  );
}
