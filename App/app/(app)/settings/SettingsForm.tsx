"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { updateSettings, getSettings, updateCustomerProfile } from "@/app/actions/settings";
import { formatRupees, parseRupeesAllowZero } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { fyOf, listFys } from "@/lib/financialYear";
import type { CustomerRow, ExportLogRow, SettingsRow } from "@/lib/types";

const inputClass =
  "w-full min-h-11 rounded-lg border border-surface-border bg-background px-3 py-2 text-base text-foreground placeholder:text-foreground-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60";
const labelClass = "block text-sm font-medium text-foreground mb-1";

interface Props {
  initialSettings: SettingsRow | null;
  initialCustomer?: CustomerRow | null;
  initialExportLogs?: ExportLogRow[];
  canEdit: boolean;
  hasEntries: boolean;
}

export function SettingsForm({
  initialSettings,
  initialCustomer,
  initialExportLogs = [],
  canEdit,
  hasEntries,
}: Props) {
  // Settings state
  const [loadedUpdatedAt, setLoadedUpdatedAt] = useState(initialSettings?.updated_at ?? "");
  const [trackingMonth, setTrackingMonth] = useState(
    initialSettings?.tracking_start_month ? initialSettings.tracking_start_month.slice(0, 7) : "",
  );
  const [openingBalance, setOpeningBalance] = useState(
    initialSettings
      ? formatRupees(initialSettings.opening_balance_paise).replace("₹", "").replace(/,/g, "")
      : "0",
  );
  const [balanceFloor, setBalanceFloor] = useState(
    initialSettings
      ? formatRupees(initialSettings.balance_floor_paise).replace("₹", "").replace(/,/g, "")
      : "15000",
  );
  const [warningBuffer, setWarningBuffer] = useState(
    initialSettings
      ? formatRupees(initialSettings.warning_buffer_paise).replace("₹", "").replace(/,/g, "")
      : "5000",
  );
  const [emergencyTarget, setEmergencyTarget] = useState(
    initialSettings
      ? formatRupees(initialSettings.emergency_target_paise).replace("₹", "").replace(/,/g, "")
      : "500",
  );
  const [floorBasis, setFloorBasis] = useState<"total" | "usable">(
    initialSettings?.floor_basis ?? "total",
  );

  // Profile & Privacy state
  const [displayName, setDisplayName] = useState(initialCustomer?.display_name ?? "");
  const [shareWithCa, setShareWithCa] = useState(Boolean(initialCustomer?.share_with_ca));
  const [confirmingShareModal, setConfirmingShareModal] = useState(false);

  // Export controls state
  const fys = listFys(initialSettings?.tracking_start_month ?? null);
  const currentFy = fyOf(new Date()).code;
  const [exportFy, setExportFy] = useState(currentFy);
  const [exportCustomFrom, setExportCustomFrom] = useState("");
  const [exportCustomTo, setExportCustomTo] = useState("");
  const [useCustomExportRange, setUseCustomExportRange] = useState(false);

  const [initialMonth] = useState(
    initialSettings?.tracking_start_month ? initialSettings.tracking_start_month.slice(0, 7) : "",
  );
  const [initialOpening] = useState(
    initialSettings
      ? formatRupees(initialSettings.opening_balance_paise).replace("₹", "").replace(/,/g, "")
      : "0",
  );

  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  // Check if user changed opening balance or start month when entries already exist
  const hasHistoricalChange =
    hasEntries &&
    (trackingMonth !== initialMonth || openingBalance.trim() !== initialOpening.trim());

  function reload() {
    startTransition(async () => {
      const res = await getSettings();
      if (!res.ok) return setError(res.error);
      const s = res.settings;
      if (s) {
        setLoadedUpdatedAt(s.updated_at);
        setTrackingMonth(s.tracking_start_month ? s.tracking_start_month.slice(0, 7) : "");
        setOpeningBalance(formatRupees(s.opening_balance_paise).replace("₹", "").replace(/,/g, ""));
        setBalanceFloor(formatRupees(s.balance_floor_paise).replace("₹", "").replace(/,/g, ""));
        setWarningBuffer(formatRupees(s.warning_buffer_paise).replace("₹", "").replace(/,/g, ""));
        setEmergencyTarget(formatRupees(s.emergency_target_paise).replace("₹", "").replace(/,/g, ""));
        setFloorBasis(s.floor_basis);
      }
      setConflict(false);
      setError("Reloaded latest settings. Please review and save again.");
    });
  }

  function handleShareToggle(nextChecked: boolean) {
    if (nextChecked) {
      // Turning ON requires confirmation
      setConfirmingShareModal(true);
    } else {
      // Turning OFF applies immediately
      setShareWithCa(false);
    }
  }

  function confirmShare() {
    setShareWithCa(true);
    setConfirmingShareModal(false);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);
    setSaved(false);

    // Client-side quick check
    if (!displayName.trim()) {
      return setError("Display name is required.");
    }
    const openRes = parseRupeesAllowZero(openingBalance);
    if (!openRes.ok) return setError(`Opening balance: ${openRes.error}`);
    const floorRes = parseRupeesAllowZero(balanceFloor);
    if (!floorRes.ok) return setError(`Balance floor: ${floorRes.error}`);
    const bufRes = parseRupeesAllowZero(warningBuffer);
    if (!bufRes.ok) return setError(`Warning buffer: ${bufRes.error}`);
    const emgRes = parseRupeesAllowZero(emergencyTarget);
    if (!emgRes.ok) return setError(`Emergency target: ${emgRes.error}`);

    startTransition(async () => {
      // 1. Update customer profile (display name and share_with_ca)
      const profRes = await updateCustomerProfile(displayName.trim(), shareWithCa);
      if (!profRes.ok) {
        setError(profRes.error);
        return;
      }

      // 2. Update financial settings
      const setRes = await updateSettings(loadedUpdatedAt, {
        opening_balance: openingBalance,
        balance_floor: balanceFloor,
        warning_buffer: warningBuffer,
        emergency_target: emergencyTarget,
        floor_basis: floorBasis,
        tracking_start_month: trackingMonth ? `${trackingMonth}-01` : "",
      });

      if (!setRes.ok) {
        setError(setRes.error);
        setConflict(Boolean(setRes.conflict));
        return;
      }

      setSaved(true);
      setTimeout(() => setSaved(false), 5000);
    });
  }

  if (!canEdit) {
    return (
      <div className="space-y-6">
        {/* Customer Profile (Read-only for Auditor) */}
        <div className="rounded-xl border border-surface-border bg-surface p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between border-b border-surface-border pb-3">
            <h2 className="text-base font-semibold">Customer Profile & Sharing</h2>
            <span className="rounded border border-surface-border px-2 py-0.5 text-xs text-foreground-muted">
              Read-only (Auditor)
            </span>
          </div>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-foreground-muted">Customer Name</dt>
              <dd className="text-base font-medium">
                {initialCustomer?.display_name || "Customer"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-foreground-muted">CA Sharing Status</dt>
              <dd className="text-base font-medium text-emerald-400">
                Active (Shared with CA)
              </dd>
            </div>
          </dl>
        </div>

        {/* Ledger Settings (Read-only for Auditor) */}
        <div className="rounded-xl border border-surface-border bg-surface p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between border-b border-surface-border pb-3">
            <h2 className="text-base font-semibold">Ledger & Balance Settings</h2>
            <span className="rounded border border-surface-border px-2 py-0.5 text-xs text-foreground-muted">
              Read-only (Auditor)
            </span>
          </div>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-foreground-muted">Tracking Start Month</dt>
              <dd className="text-base font-medium">
                {initialSettings?.tracking_start_month
                  ? initialSettings.tracking_start_month.slice(0, 7)
                  : "Not configured"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-foreground-muted">Opening Balance</dt>
              <dd className="text-base font-medium">
                {formatRupees(initialSettings?.opening_balance_paise ?? 0)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-foreground-muted">Balance Floor</dt>
              <dd className="text-base font-medium">
                {formatRupees(initialSettings?.balance_floor_paise ?? 1500000)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-foreground-muted">Warning Buffer</dt>
              <dd className="text-base font-medium">
                {formatRupees(initialSettings?.warning_buffer_paise ?? 500000)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-foreground-muted">Emergency Fund Target</dt>
              <dd className="text-base font-medium">
                {formatRupees(initialSettings?.emergency_target_paise ?? 50000)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-foreground-muted">Floor Basis</dt>
              <dd className="text-base font-medium">
                {initialSettings?.floor_basis === "usable"
                  ? "Usable balance (Total − Reserve)"
                  : "Total balance"}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Profile & Privacy Section */}
      <div className="rounded-xl border border-surface-border bg-surface p-6 shadow-sm">
        <h2 className="mb-4 text-base font-semibold">Profile & Privacy</h2>

        <div className="space-y-5">
          <div>
            <label htmlFor="display_name" className={labelClass}>
              Display Name
            </label>
            <input
              id="display_name"
              type="text"
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name or nickname"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-foreground-muted">
              Used to identify your account and personalize your ledger.
            </p>
          </div>

          <div className="rounded-xl border border-surface-border bg-background p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <label htmlFor="share_with_ca" className="text-sm font-semibold text-foreground cursor-pointer">
                  Share my ledger with the CA
                </label>
                <p className="mt-1 text-xs text-foreground-muted">
                  When enabled, your CA (Khanak) can view your income, spending, balances, categories, and notes in read-only mode, and can leave notes on your entries. She cannot add, edit, or delete any of your financial records. Turning this off revokes her access immediately. Past notes and conversation history will remain safely preserved in your records.
                </p>
              </div>

              <input
                id="share_with_ca"
                type="checkbox"
                checked={shareWithCa}
                onChange={(e) => handleShareToggle(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-surface-border text-accent focus:ring-accent cursor-pointer"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Sharing with CA */}
      {confirmingShareModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-surface-border bg-surface p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <span className="text-2xl" aria-hidden="true">🤝</span>
              <h3 className="text-base font-bold text-foreground">
                Share Ledger with CA Khanak?
              </h3>
            </div>
            <p className="text-sm text-foreground-muted">
              Are you sure you want to share your ledger? Khanak will be granted read-only visibility to inspect your vouchers, category breakdown, summaries, and leave audit notes. She will not be able to modify or delete any of your entries. You can revoke access at any time.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmingShareModal(false)}
                className="min-h-10 rounded-lg border border-surface-border px-4 text-xs font-semibold hover:bg-surface-raised"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmShare}
                className="min-h-10 rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hover"
              >
                Confirm & Enable Sharing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ledger & Balance Settings */}
      <div className="rounded-xl border border-surface-border bg-surface p-6 shadow-sm">
        <h2 className="mb-4 text-base font-semibold">Ledger & Balance Settings</h2>

        {hasHistoricalChange && (
          <div role="alert" className="mb-5 rounded-lg border border-alert-amber/60 bg-amber-950/40 p-3 text-sm text-amber-200">
            <span aria-hidden="true" className="font-bold">⚠ Note: </span>
            You have existing income or spending records. Modifying the opening balance or tracking start month will alter past and current balance calculations.
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="tracking_start_month" className={labelClass}>
              Tracking Start Month
            </label>
            <input
              id="tracking_start_month"
              type="month"
              value={trackingMonth}
              onChange={(e) => setTrackingMonth(e.target.value)}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-foreground-muted">
              First month of your ledger. Balance summaries start from this month.
            </p>
          </div>

          <div>
            <label htmlFor="opening_balance" className={labelClass}>
              Opening Balance (₹)
            </label>
            <input
              id="opening_balance"
              inputMode="decimal"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
              placeholder="0.00"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-foreground-muted">
              Initial bank balance before tracking began.
            </p>
          </div>

          <div>
            <label htmlFor="balance_floor" className={labelClass}>
              Balance Floor (₹)
            </label>
            <input
              id="balance_floor"
              inputMode="decimal"
              value={balanceFloor}
              onChange={(e) => setBalanceFloor(e.target.value)}
              placeholder="15,000"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-foreground-muted">
              Safety floor. Triggers a red breach alert if balance drops below this.
            </p>
          </div>

          <div>
            <label htmlFor="warning_buffer" className={labelClass}>
              Warning Buffer (₹)
            </label>
            <input
              id="warning_buffer"
              inputMode="decimal"
              value={warningBuffer}
              onChange={(e) => setWarningBuffer(e.target.value)}
              placeholder="5,000"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-foreground-muted">
              Alert zone above floor. Amber warning triggers within this buffer.
            </p>
          </div>

          <div>
            <label htmlFor="emergency_target" className={labelClass}>
              Emergency Fund Target (₹)
            </label>
            <input
              id="emergency_target"
              inputMode="decimal"
              value={emergencyTarget}
              onChange={(e) => setEmergencyTarget(e.target.value)}
              placeholder="500"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-foreground-muted">
              Reserve target for emergencies. Refills automatically at month end.
            </p>
          </div>

          <div>
            <label htmlFor="floor_basis" className={labelClass}>
              Balance Floor Basis
            </label>
            <select
              id="floor_basis"
              value={floorBasis}
              onChange={(e) => setFloorBasis(e.target.value as "total" | "usable")}
              className={inputClass}
            >
              <option value="total">Total Balance</option>
              <option value="usable">Usable Balance (Total − Reserve)</option>
            </select>
            <p className="mt-1 text-xs text-foreground-muted">
              Determines which balance is tested against the safety floor.
            </p>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-5 rounded-lg border border-alert-red/60 bg-red-950/40 px-3 py-2 text-sm text-red-200">
            <span aria-hidden="true">⚠ </span>{error}
          </p>
        )}

        {conflict && (
          <button
            type="button"
            onClick={reload}
            disabled={pending}
            className="mt-3 min-h-11 rounded-lg border border-surface-border px-4 text-sm font-medium hover:bg-surface-raised"
          >
            Reload latest version
          </button>
        )}

        {saved && (
          <p role="status" className="mt-5 rounded-lg border border-emerald-500/50 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">
            ✓ Settings saved successfully.
          </p>
        )}

        <div className="mt-6">
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 w-full rounded-lg bg-accent px-5 font-semibold text-white hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60 sm:w-auto"
          >
            {pending ? "Saving…" : "Save Settings"}
          </button>
        </div>
      </div>

      {/* Your Data & Export Section */}
      <div className="rounded-xl border border-surface-border bg-surface p-6 shadow-sm">
        <h2 className="text-base font-semibold text-foreground">Your Data</h2>
        <p className="mt-1 text-xs text-foreground-muted">
          Download records in open formats or review past exports of your data.
        </p>

        {/* Excel Export */}
        <div className="mt-6 space-y-3 rounded-lg border border-surface-border bg-background p-4">
          <h3 className="text-sm font-semibold text-foreground">Export to Excel (.xlsx)</h3>
          <p className="text-xs text-foreground-muted">
            Includes summary, inflows, spending, CA review notes, and bucket definitions. All money figures are exported with exact 2-decimal precision.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="flex items-center gap-2">
              <label htmlFor="export-fy" className="text-xs font-semibold text-foreground-muted">
                Period:
              </label>
              <select
                id="export-fy"
                value={useCustomExportRange ? "custom" : exportFy}
                onChange={(e) => {
                  if (e.target.value === "custom") {
                    setUseCustomExportRange(true);
                  } else {
                    setUseCustomExportRange(false);
                    setExportFy(e.target.value);
                  }
                }}
                className="min-h-10 rounded-lg border border-surface-border bg-surface px-3 text-xs font-medium text-foreground"
              >
                {fys.map((f) => (
                  <option key={f.code} value={f.code}>
                    {f.label} ({formatDate(f.start)} – {formatDate(f.end)})
                  </option>
                ))}
                <option value="custom">Custom Date Range…</option>
              </select>
            </div>

            <a
              href={
                useCustomExportRange && exportCustomFrom && exportCustomTo
                  ? `/export?from=${exportCustomFrom}&to=${exportCustomTo}`
                  : `/export?fy=${exportFy}`
              }
              className="inline-flex min-h-10 items-center justify-center rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hover"
            >
              Download Workbook (.xlsx)
            </a>
          </div>

          {useCustomExportRange && (
            <div className="flex flex-wrap items-center gap-2 border-t border-surface-border pt-3">
              <span className="text-xs text-foreground-muted">From:</span>
              <input
                type="date"
                value={exportCustomFrom}
                onChange={(e) => setExportCustomFrom(e.target.value)}
                className="min-h-9 rounded-lg border border-surface-border bg-surface px-2 text-xs"
              />
              <span className="text-xs text-foreground-muted">To:</span>
              <input
                type="date"
                value={exportCustomTo}
                onChange={(e) => setExportCustomTo(e.target.value)}
                className="min-h-9 rounded-lg border border-surface-border bg-surface px-2 text-xs"
              />
            </div>
          )}
        </div>

        {/* JSON Full Data Download */}
        <div className="mt-4 space-y-2 rounded-lg border border-surface-border bg-background p-4">
          <h3 className="text-sm font-semibold text-foreground">Download all my data (.json)</h3>
          <p className="text-xs text-foreground-muted">
            Downloads a single structured JSON file containing all your records (profile, settings, buckets, income, spending, CA notes, change logs, and export logs), including marked soft-deleted entries.
          </p>
          <div className="pt-2">
            <a
              href="/export/full-data"
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-surface-border bg-surface px-4 text-xs font-semibold text-foreground hover:bg-surface-raised"
            >
              Download Full Data Dump (.json)
            </a>
          </div>
        </div>

        {/* Privacy Link */}
        <div className="mt-4 flex items-center justify-between rounded-lg border border-surface-border bg-background p-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Privacy Notice</h3>
            <p className="text-xs text-foreground-muted">
              Review who has access to your data, how backups are handled, and how to request account deletion.
            </p>
          </div>
          <Link
            href="/privacy"
            className="text-xs font-semibold text-blue-400 hover:underline"
          >
            Read Notice →
          </Link>
        </div>

        {/* Exports of my data log */}
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-foreground">Exports of my data</h3>
          <p className="mt-0.5 text-xs text-foreground-muted">
            Every workbook or data export generated by you or the CA is recorded here.
          </p>

          {initialExportLogs.length === 0 ? (
            <div className="mt-3 rounded-lg border border-surface-border bg-background/50 p-4 text-center text-xs text-foreground-muted">
              No exports have been recorded yet.
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-lg border border-surface-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-surface-border bg-surface-raised text-foreground-muted">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Date (IST)</th>
                    <th className="px-3 py-2 font-semibold">Exporter</th>
                    <th className="px-3 py-2 font-semibold">Type</th>
                    <th className="px-3 py-2 font-semibold">Period</th>
                    <th className="px-3 py-2 font-semibold">Rows</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border bg-background">
                  {initialExportLogs.map((log) => {
                    const isSelf = initialCustomer && log.exported_by === initialCustomer.id;
                    const counts = log.row_counts ?? {};
                    const countSummary = Object.entries(counts)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(", ");

                    return (
                      <tr key={log.id} className="hover:bg-surface/50">
                        <td className="whitespace-nowrap px-3 py-2 text-foreground-muted">
                          {formatDate(log.created_at)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-medium text-foreground">
                          {isSelf ? "You" : "The CA"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-foreground-muted">
                          {log.kind === "workbook" ? "Excel Workbook" : "Full Data JSON"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-foreground-muted">
                          {log.period_from && log.period_to
                            ? `${formatDate(log.period_from)} – ${formatDate(log.period_to)}`
                            : "All time"}
                        </td>
                        <td className="max-w-xs truncate px-3 py-2 text-foreground-muted" title={countSummary}>
                          {countSummary || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
