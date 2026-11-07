import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { checkLedgerEntriesExist, getCustomerProfile, getSettings } from "@/app/actions/settings";
import { SettingsForm } from "./SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const [settingsRes, profileRes, entriesRes] = await Promise.all([
    getSettings(),
    getCustomerProfile(),
    checkLedgerEntriesExist(),
  ]);

  const initialSettings = settingsRes.ok ? settingsRes.settings : null;
  const initialCustomer = profileRes.ok ? profileRes.customer : null;
  const hasEntries = entriesRes.ok ? entriesRes.hasEntries : false;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-foreground-muted">
          Configure profile name, CA sharing, tracking boundaries, opening balance, emergency fund target, and balance floors.
        </p>
      </div>

      <SettingsForm
        initialSettings={initialSettings}
        initialCustomer={initialCustomer}
        canEdit={true}
        hasEntries={hasEntries}
      />
    </div>
  );
}
