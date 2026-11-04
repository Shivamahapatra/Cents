import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { checkLedgerEntriesExist, getSettings } from "@/app/actions/settings";
import { SettingsForm } from "./SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [settingsRes, entriesRes] = await Promise.all([
    getSettings(),
    checkLedgerEntriesExist(),
  ]);

  const initialSettings = settingsRes.ok ? settingsRes.settings : null;
  const hasEntries = entriesRes.ok ? entriesRes.hasEntries : false;
  const canEdit = session.role === "admin";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-foreground-muted">
          Configure tracking boundaries, opening balance, emergency fund target, and balance floors.
        </p>
      </div>

      <SettingsForm
        initialSettings={initialSettings}
        canEdit={canEdit}
        hasEntries={hasEntries}
      />
    </div>
  );
}

