"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { updateSettings, getSettings, updateCustomerProfile } from "@/app/actions/settings";
import { formatRupees, parseRupeesAllowZero } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { fyOf, listFys } from "@/lib/financialYear";
import type { CustomerRow, ExportLogRow, SettingsRow } from "@/lib/types";

const inputClass =
  "w-full min-h-11 rounded-xl border border-surface-container-highest bg-surface-container px-3.5 py-2 text-sm text-on-surface placeholder:text-outline-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container transition-all disabled:opacity-60";
const labelClass = "block text-xs font-semibold text-on-surface-variant uppercase tracking-wider mb-1.5";

interface Props {
  initialSettings: SettingsRow | null;
  initialCustomer?: CustomerRow | null;
  initialExportLogs?: ExportLogRow[];
  canEdit: boolean;
  isDemo?: boolean;
  hasEntries: boolean;
}

export function SettingsForm({
  initialSettings,
  initialCustomer,
  initialExportLogs = [],
  canEdit,
  isDemo = false,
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

  // READ-ONLY AUDITOR VIEW
  if (!canEdit) {
    return (
      <div className="space-y-6">
        {/* Customer Profile & Sharing (Auditor Read-only) */}
        <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-surface-container-highest/60 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="text-xl" aria-hidden="true">👤</span>
              <h2 className="text-sm sm:text-base font-bold text-on-surface">Client Profile & Sharing</h2>
            </div>
            <span className="px-2.5 py-0.5 rounded-full border border-surface-container-highest bg-surface-container text-[11px] font-semibold text-on-surface-variant">
              Read-only (Auditor)
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
            <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
              <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Client Name</dt>
              <dd className="text-sm font-bold text-on-surface mt-1">
                {initialCustomer?.display_name || "Customer"}
              </dd>
            </div>
            <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
              <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">CA Sharing Status</dt>
              <dd className="text-sm font-bold text-secondary-emerald mt-1 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-secondary-emerald" />
                <span>Active (Shared with CA)</span>
              </dd>
            </div>
          </dl>
        </div>

        {/* Ledger & Balance Settings (Auditor Read-only) */}
        <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-surface-container-highest/60 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="text-xl" aria-hidden="true">⚙️</span>
              <h2 className="text-sm sm:text-base font-bold text-on-surface">Ledger & Balance Settings</h2>
            </div>
            <span className="px-2.5 py-0.5 rounded-full border border-surface-container-highest bg-surface-container text-[11px] font-semibold text-on-surface-variant">
              Read-only (Auditor)
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
              <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Tracking Start Month</dt>
              <dd className="text-sm font-semibold text-on-surface mt-1">
                {initialSettings?.tracking_start_month
                  ? initialSettings.tracking_start_month.slice(0, 7)
                  : "Not configured"}
              </dd>
            </div>
            <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
              <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Opening Balance</dt>
              <dd className="text-sm font-bold text-on-surface mt-1">
                {formatRupees(initialSettings?.opening_balance_paise ?? 0)}
              </dd>
            </div>
            <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
              <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Safety Balance Floor</dt>
              <dd className="text-sm font-bold text-on-surface mt-1">
                {formatRupees(initialSettings?.balance_floor_paise ?? 1500000)}
              </dd>
            </div>
            <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
              <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Warning Buffer</dt>
              <dd className="text-sm font-semibold text-on-surface mt-1">
                {formatRupees(initialSettings?.warning_buffer_paise ?? 500000)}
              </dd>
            </div>
            <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
              <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Emergency Fund Target</dt>
              <dd className="text-sm font-semibold text-on-surface mt-1">
                {formatRupees(initialSettings?.emergency_target_paise ?? 50000)}
              </dd>
            </div>
            <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
              <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Floor Testing Basis</dt>
              <dd className="text-sm font-semibold text-on-surface mt-1">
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

  // CUSTOMER EDITABLE VIEW
  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {isDemo && (
        <div
          role="status"
          className="rounded-xl border border-alert-amber/40 bg-amber-950/30 p-3.5 text-xs text-amber-200 flex items-center gap-2"
        >
          <span aria-hidden="true">⚠</span>
          <span>
            Demo account: settings, CA sharing, password changes, and data exports are disabled.
          </span>
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* MAIN CONFIGURATION COLUMN (Left / 7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Card 1: Profile & Privacy */}
          <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-2.5 border-b border-surface-container-highest/60 pb-3">
              <span className="text-lg" aria-hidden="true">👤</span>
              <h2 className="text-sm sm:text-base font-bold text-on-surface">Profile & Sharing</h2>
            </div>

            <div className="space-y-4">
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
                <p className="mt-1 text-xs text-on-surface-variant">
                  Identifies your account and personalizes your ledger.
                </p>
              </div>

              {/* CA Sharing Switch Card */}
              <div className="rounded-xl border border-surface-container-highest bg-surface-container p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <label htmlFor="share_with_ca" className="text-sm font-semibold text-on-surface cursor-pointer flex items-center gap-2">
                      <span>Share ledger with CA Khanak</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          shareWithCa
                            ? "bg-secondary-emerald/15 text-secondary-emerald border border-secondary-emerald/30"
                            : "bg-surface-container-highest text-on-surface-variant"
                        }`}
                      >
                        {shareWithCa ? "Active" : "Off"}
                      </span>
                    </label>
                    <p className="text-xs text-on-surface-variant leading-relaxed">
                      When enabled, your CA (Khanak) can view your income, spending, balances, categories, and notes in read-only mode, and can leave notes on your entries. She cannot add, edit, or delete any of your financial records. Turning this off revokes her access immediately. Past notes and conversation history will remain safely preserved in your records.
                    </p>
                  </div>

                  <input
                    id="share_with_ca"
                    type="checkbox"
                    checked={shareWithCa}
                    onChange={(e) => handleShareToggle(e.target.checked)}
                    className="mt-1 h-5 w-5 rounded border-surface-container-highest bg-surface-container-low text-primary-container focus:ring-primary-container cursor-pointer shrink-0"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Ledger & Runway Settings */}
          <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-2.5 border-b border-surface-container-highest/60 pb-3">
              <span className="text-lg" aria-hidden="true">⚙️</span>
              <h2 className="text-sm sm:text-base font-bold text-on-surface">Ledger & Balance Settings</h2>
            </div>

            {hasHistoricalChange && (
              <div role="alert" className="rounded-xl border border-alert-amber/60 bg-amber-950/40 p-3.5 text-xs text-amber-200 flex items-start gap-2">
                <span aria-hidden="true" className="font-bold shrink-0">⚠</span>
                <span>
                  <strong>Note:</strong> You have existing income or spending records. Modifying the opening balance or tracking start month will alter past and current balance calculations.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                <p className="mt-1 text-xs text-on-surface-variant">
                  First month of your ledger. Balance summaries start from here.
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
                <p className="mt-1 text-xs text-on-surface-variant">
                  Initial bank balance before tracking began.
                </p>
              </div>

              <div>
                <label htmlFor="balance_floor" className={labelClass}>
                  Safety Balance Floor (₹)
                </label>
                <input
                  id="balance_floor"
                  inputMode="decimal"
                  value={balanceFloor}
                  onChange={(e) => setBalanceFloor(e.target.value)}
                  placeholder="15,000"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-on-surface-variant">
                  Triggers a critical red breach alert if balance drops below this.
                </p>
              </div>

              <div>
                <label htmlFor="warning_buffer" className={labelClass}>
                  Warning Buffer Zone (₹)
                </label>
                <input
                  id="warning_buffer"
                  inputMode="decimal"
                  value={warningBuffer}
                  onChange={(e) => setWarningBuffer(e.target.value)}
                  placeholder="5,000"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-on-surface-variant">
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
                  placeholder="50,000"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-on-surface-variant">
                  Dedicated reserve target. Refills automatically at month-end.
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
                <p className="mt-1 text-xs text-on-surface-variant">
                  Which balance is tested against the safety floor.
                </p>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-alert-red/70 bg-red-950/40 p-3 text-xs text-red-200 flex items-center gap-2">
                <span aria-hidden="true">⚠</span>
                <span>{error}</span>
              </div>
            )}

            {conflict && (
              <div>
                <button
                  type="button"
                  onClick={reload}
                  disabled={pending}
                  className="px-4 py-2 rounded-xl border border-surface-container-highest bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
                >
                  Reload latest version
                </button>
              </div>
            )}

            {saved && (
              <div role="status" className="rounded-xl border border-secondary-emerald/50 bg-emerald-950/40 p-3 text-xs text-secondary-emerald flex items-center gap-2">
                <span>✓</span>
                <span>Settings saved successfully.</span>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={pending || isDemo}
                className="px-6 py-2.5 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold shadow-[0_0_16px_rgba(37,99,235,0.4)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-60 cursor-pointer"
              >
                {isDemo ? "Disabled in Demo" : pending ? "Saving…" : "Save Settings"}
              </button>
            </div>
          </div>
        </div>

        {/* SIDE COLUMN: SECURITY, EXPORTS & PRIVACY (Right / 5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Card 3: Account Security */}
          <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 border-b border-surface-container-highest/60 pb-3">
              <span className="text-lg" aria-hidden="true">🔒</span>
              <h2 className="text-sm sm:text-base font-bold text-on-surface">Account Security</h2>
            </div>

            <div className="space-y-3">
              {!isDemo && (
                <div className="rounded-xl border border-surface-container-highest bg-surface-container p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-semibold text-on-surface">Account Password</h3>
                    <p className="text-[11px] text-on-surface-variant">Update your account credentials</p>
                  </div>
                  <Link
                    href="/change-password"
                    className="px-3 py-1.5 rounded-lg border border-surface-container-highest bg-surface-container-low hover:bg-surface-container-high text-xs font-semibold text-primary-soft hover:text-white transition-colors cursor-pointer"
                  >
                    Change →
                  </Link>
                </div>
              )}

              <div className="rounded-xl border border-surface-container-highest bg-surface-container p-3.5 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold text-on-surface">Authenticator (TOTP)</h3>
                  <p className="text-[11px] text-on-surface-variant">
                    {isDemo ? "Skipped for the demo account" : "Mandatory two-factor authentication"}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    isDemo
                      ? "bg-amber-950/40 border border-alert-amber/40 text-amber-200"
                      : "bg-secondary-emerald/15 border border-secondary-emerald/30 text-secondary-emerald"
                  }`}
                >
                  {isDemo ? "Demo" : "Active"}
                </span>
              </div>
            </div>
          </div>

          {/* Card 4: Your Data & Portability */}
          <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 border-b border-surface-container-highest/60 pb-3">
              <span className="text-lg" aria-hidden="true">📦</span>
              <h2 className="text-sm sm:text-base font-bold text-on-surface">Your Data</h2>
            </div>
            <p className="text-xs text-on-surface-variant">
              Download your complete financial records in open, portable formats.
            </p>

            {/* Excel Export */}
            <div className="rounded-xl border border-surface-container-highest bg-surface-container p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-on-surface">Export to Excel (.xlsx)</h3>
                <span className="text-[10px] font-semibold text-secondary-emerald bg-secondary-emerald/15 px-2 py-0.5 rounded border border-secondary-emerald/30">
                  Workbook
                </span>
              </div>
              <p className="text-[11px] text-on-surface-variant leading-relaxed">
                Includes summary, income, spending, CA notes, and bucket paths with exact 2-decimal precision.
              </p>

              <div className="space-y-2 pt-1">
                <div>
                  <label htmlFor="export-fy" className="block text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider mb-1">
                    Period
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
                    className="w-full min-h-9 rounded-xl border border-surface-container-highest bg-surface-container-low px-2.5 text-xs text-on-surface outline-none"
                  >
                    {fys.map((f) => (
                      <option key={f.code} value={f.code}>
                        {f.label} ({formatDate(f.start)} – {formatDate(f.end)})
                      </option>
                    ))}
                    <option value="custom">Custom Date Range…</option>
                  </select>
                </div>

                {useCustomExportRange && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <span className="block text-[10px] text-on-surface-variant mb-1">From:</span>
                      <input
                        type="date"
                        value={exportCustomFrom}
                        onChange={(e) => setExportCustomFrom(e.target.value)}
                        className="w-full min-h-9 rounded-xl border border-surface-container-highest bg-surface-container-low px-2 text-xs text-on-surface"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-on-surface-variant mb-1">To:</span>
                      <input
                        type="date"
                        value={exportCustomTo}
                        onChange={(e) => setExportCustomTo(e.target.value)}
                        className="w-full min-h-9 rounded-xl border border-surface-container-highest bg-surface-container-low px-2 text-xs text-on-surface"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-1">
                  {isDemo ? (
                    <span className="w-full min-h-10 rounded-xl bg-surface-container-low border border-surface-container-highest/60 text-xs font-semibold text-on-surface-variant flex items-center justify-center">
                      Exports disabled in demo
                    </span>
                  ) : (
                    <a
                      href={
                        useCustomExportRange && exportCustomFrom && exportCustomTo
                          ? `/export?from=${exportCustomFrom}&to=${exportCustomTo}`
                          : `/export?fy=${exportFy}`
                      }
                      className="w-full min-h-10 rounded-xl bg-surface-container-high hover:bg-surface-container-highest border border-surface-container-highest text-xs font-semibold text-on-surface flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <svg className="w-4 h-4 text-secondary-emerald" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <span>Download Workbook (.xlsx)</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* JSON Full Data Download */}
            <div className="rounded-xl border border-surface-container-highest bg-surface-container p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-on-surface">Download all data (.json)</h3>
                <span className="text-[10px] font-semibold text-primary-soft bg-primary-container/20 px-2 py-0.5 rounded border border-primary-container/40">
                  JSON
                </span>
              </div>
              <p className="text-[11px] text-on-surface-variant leading-relaxed">
                Downloads a single JSON backup with all profile rows, settings, buckets, income, spending, audit notes, change logs, and export history.
              </p>
              <div className="pt-1">
                {isDemo ? (
                  <span className="w-full min-h-10 rounded-xl bg-surface-container-low border border-surface-container-highest/60 text-xs font-semibold text-on-surface-variant flex items-center justify-center">
                    Full data dump disabled in demo
                  </span>
                ) : (
                  <a
                    href="/export/full-data"
                    className="w-full min-h-10 rounded-xl bg-surface-container-high hover:bg-surface-container-highest border border-surface-container-highest text-xs font-semibold text-on-surface flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <svg className="w-4 h-4 text-primary-soft" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    <span>Download Full Data Dump (.json)</span>
                  </a>
                )}
              </div>
            </div>

            {/* Privacy Notice Link */}
            <div className="rounded-xl border border-surface-container-highest bg-surface-container p-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-on-surface">Privacy Notice</h3>
                <p className="text-[11px] text-on-surface-variant">Access policies & customer rights</p>
              </div>
              <Link
                href="/privacy"
                className="text-xs font-semibold text-primary-soft hover:underline shrink-0"
              >
                Read Notice →
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* FULL WIDTH SECTION: EXPORTS AUDIT LOG */}
      <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-surface-container-highest/60 pb-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-on-surface">Exports of my data</h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Every workbook or data export generated by you or the CA is recorded here.
            </p>
          </div>
          <span className="text-xs font-semibold text-on-surface-variant">
            {initialExportLogs.length} {initialExportLogs.length === 1 ? "log" : "logs"}
          </span>
        </div>

        {initialExportLogs.length === 0 ? (
          <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-6 text-center text-xs text-on-surface-variant">
            No exports have been recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-surface-container-highest/60">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="border-b border-surface-container-highest bg-surface-container text-on-surface-variant uppercase text-[10px] font-semibold tracking-wider">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Date (IST)</th>
                  <th className="py-2.5 px-4 font-semibold">Exporter</th>
                  <th className="py-2.5 px-4 font-semibold">Type</th>
                  <th className="py-2.5 px-4 font-semibold">Period</th>
                  <th className="py-2.5 px-4 font-semibold">Rows</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-highest/40 bg-surface-container-low">
                {initialExportLogs.map((log) => {
                  const isSelf = initialCustomer && log.exported_by === initialCustomer.id;
                  const counts = log.row_counts ?? {};
                  const countSummary = Object.entries(counts)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(", ");

                  return (
                    <tr key={log.id} className="hover:bg-surface-container/50 transition-colors">
                      <td className="whitespace-nowrap py-3 px-4 text-on-surface-variant font-medium">
                        {formatDate(log.created_at)}
                      </td>
                      <td className="whitespace-nowrap py-3 px-4 font-semibold text-on-surface">
                        {isSelf ? "You" : "The CA"}
                      </td>
                      <td className="whitespace-nowrap py-3 px-4 text-on-surface-variant">
                        {log.kind === "workbook" ? "Excel Workbook" : "Full Data JSON"}
                      </td>
                      <td className="whitespace-nowrap py-3 px-4 text-on-surface-variant">
                        {log.period_from && log.period_to
                          ? `${formatDate(log.period_from)} – ${formatDate(log.period_to)}`
                          : "All time"}
                      </td>
                      <td className="max-w-xs truncate py-3 px-4 text-on-surface-variant" title={countSummary}>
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

      {/* Confirmation Modal for Sharing with CA */}
      {confirmingShareModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-surface-container-lowest/80 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-surface-container-highest bg-surface-container-low p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 border-b border-surface-container-highest/60 pb-3">
              <span className="text-2xl" aria-hidden="true">🤝</span>
              <h3 className="text-base font-bold text-on-surface">
                Share Ledger with CA Khanak?
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Are you sure you want to share your ledger? Khanak will be granted read-only visibility to inspect your vouchers, category breakdown, summaries, and leave audit notes. She will not be able to modify or delete any of your entries. You can revoke access at any time.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmingShareModal(false)}
                className="px-4 py-2 rounded-xl border border-surface-container-highest bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmShare}
                className="px-4 py-2 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold hover:brightness-110 active:scale-95 transition-all cursor-pointer"
              >
                Confirm & Enable Sharing
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
