"use client";

import { useState, useTransition } from "react";
import { updateSettings, getSettings, updateCustomerProfile } from "@/app/actions/settings";
import { formatRupees, parseRupeesAllowZero } from "@/lib/money";
import type { CustomerRow, SettingsRow } from "@/lib/types";

const inputClass =
  "w-full min-h-11 rounded-lg border border-surface-border bg-background px-3 py-2 text-base text-foreground placeholder:text-foreground-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60";
const labelClass = "block text-sm font-medium text-foreground mb-1";

interface Props {
  initialSettings: SettingsRow | null;
  initialCustomer?: CustomerRow | null;
  canEdit: boolean;
  hasEntries: boolean;
}

export function SettingsForm({ initialSettings, initialCustomer, canEdit, hasEntries }: Props) {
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
    </form>
  );
}
