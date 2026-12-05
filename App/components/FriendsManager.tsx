"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addFriend, resetFriendAuthenticator } from "@/app/actions/friends";
import { formatDateTimeIST } from "@/lib/dates";
import {
  formatActivityDateRelative,
  getInactivityStatus,
  type InactivityStatus,
} from "@/lib/friendActivity";
import type { AllowedUserDirectoryRow, OwnerActionRow } from "@/lib/types";

interface FriendsManagerProps {
  initialUsers: AllowedUserDirectoryRow[];
  initialActions: OwnerActionRow[];
  actorUserId: string;
  nowIso: string;
}

function InactivityBadge({ status }: { status: InactivityStatus }) {
  if (!status) return null;
  const isLong = status === "long_inactive";
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${
        isLong
          ? "border-negative/50 bg-negative-tint text-negative"
          : "border-warning/50 bg-warning-tint text-warning"
      }`}
    >
      <svg
        className={`w-3 h-3 shrink-0 ${isLong ? "text-negative" : "text-warning"}`}
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
        />
      </svg>
      <span>{isLong ? "Long inactive" : "Inactive"}</span>
    </span>
  );
}

interface OneTimeCredentials {
  email: string;
  displayName: string;
  temporaryPassword: string;
}

export function FriendsManager({
  initialUsers,
  initialActions,
  actorUserId,
  nowIso,
}: FriendsManagerProps) {
  const now = new Date(nowIso);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [oneTimeCreds, setOneTimeCreds] = useState<OneTimeCredentials | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  const [resetTarget, setResetTarget] = useState<AllowedUserDirectoryRow | null>(null);
  const [isPending, startTransition] = useTransition();

  function canResetRow(row: AllowedUserDirectoryRow): boolean {
    return (
      row.role === "customer" &&
      !row.is_owner &&
      row.account_exists &&
      Boolean(row.user_id) &&
      row.user_id !== actorUserId
    );
  }

  function handleAddFriend(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setActionError(null);
    setActionSuccess(null);

    startTransition(async () => {
      const res = await addFriend({ email, displayName });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }

      setEmail("");
      setDisplayName("");
      setCopiedCreds(false);
      setOneTimeCreds({
        email: res.email,
        displayName: res.displayName,
        temporaryPassword: res.temporaryPassword,
      });
      router.refresh();
    });
  }

  function handleConfirmReset() {
    if (!resetTarget) return;
    const targetId = resetTarget.id;
    const targetEmail = resetTarget.email;
    setActionError(null);
    setActionSuccess(null);

    startTransition(async () => {
      const res = await resetFriendAuthenticator(targetId);
      setResetTarget(null);
      if (!res.ok) {
        setActionError(res.error);
        return;
      }
      setActionSuccess(
        `Authenticator reset for ${targetEmail}. Active sessions were cleared; they will enroll two-factor authentication on next login.`,
      );
      router.refresh();
    });
  }

  async function handleCopyCredentials() {
    if (!oneTimeCreds) return;
    const text = `Cents Login\nEmail: ${oneTimeCreds.email}\nTemporary Password: ${oneTimeCreds.temporaryPassword}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      setTimeout(() => setCopiedCreds(false), 2500);
    } catch {
      setCopiedCreds(false);
    }
  }

  function closeCredentialsModal() {
    // Discard one-time temporary password from client memory immediately.
    setOneTimeCreds(null);
    setCopiedCreds(false);
  }

  return (
    <div className="space-y-6">
      {/* Add a Friend Form Card */}
      <section className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-md">
        <div className="mb-4">
          <h2 className="text-base font-bold text-on-surface tracking-tight">Add a Friend</h2>
          <p className="text-xs text-on-surface-variant mt-1">
            Creates a customer allowlist entry and login with a server-generated temporary password.
            CA sharing starts off, and your friend will be asked to replace the temporary password
            after setting up 2FA.
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="bh-toast-error mb-4 flex items-start gap-2"
          >
            <svg
              className="w-4 h-4 text-negative shrink-0 mt-0.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleAddFriend} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="space-y-1.5">
            <label
              htmlFor="friend-email"
              className="block text-[11px] font-semibold uppercase tracking-wider text-muted"
            >
              Email Address
            </label>
            <input
              id="friend-email"
              type="email"
              required
              maxLength={120}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="friend@example.com"
              className="bh-input text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="friend-name"
              className="block text-[11px] font-semibold uppercase tracking-wider text-muted"
            >
              Display Name
            </label>
            <input
              id="friend-name"
              type="text"
              required
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Priya"
              className="bh-input text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="bh-btn-primary text-xs sm:text-sm"
          >
            {isPending ? "Creating..." : "Create Friend Account"}
          </button>
        </form>
      </section>

      {/* Feedback Banners for Reset Action */}
      {actionError && (
        <div
          role="alert"
          className="bh-toast-error text-xs"
        >
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div
          role="status"
          className="bh-toast-success text-xs"
        >
          {actionSuccess}
        </div>
      )}

      {/* Allowed Users Directory */}
      <section className="bh-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-on-surface tracking-tight">Allowed Users</h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Account directory, two-factor status, and activity dates only. Zero financial figures are shown here.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-surface-container border border-surface-container-highest text-[11px] font-semibold text-on-surface-variant">
            {initialUsers.length} {initialUsers.length === 1 ? "account" : "accounts"}
          </span>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-surface-container-highest/70 text-[11px] uppercase tracking-wider text-on-surface-variant">
                <th className="py-2.5 pr-4 font-semibold">Name</th>
                <th className="py-2.5 pr-4 font-semibold">Email</th>
                <th className="py-2.5 pr-4 font-semibold">Role</th>
                <th className="py-2.5 pr-4 font-semibold">Account</th>
                <th className="py-2.5 pr-4 font-semibold">Two-Factor</th>
                <th className="py-2.5 pr-4 font-semibold">Last ledger update</th>
                <th className="py-2.5 pr-4 font-semibold">Last sign-in</th>
                <th className="py-2.5 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-highest/40">
              {initialUsers.map((row) => {
                const allowReset = canResetRow(row);
                const inactivityStatus = getInactivityStatus(row, now);
                const lastLedgerText = formatActivityDateRelative(row.last_ledger_update_at, now);
                const lastSignInText = formatActivityDateRelative(row.last_sign_in_at, now);
                return (
                  <tr key={row.id} className="hover:bg-surface-container/40 transition-colors">
                    <td className="py-3 pr-4 font-semibold text-on-surface">
                      {row.display_name || "—"}
                    </td>
                    <td className="py-3 pr-4 font-mono text-on-surface-variant">{row.email}</td>
                    <td className="py-3 pr-4">
                      <div className="inline-flex flex-wrap items-center gap-1.5">
                        {row.is_owner ? (
                          <span className="px-2 py-0.5 rounded-full bg-primary-container/20 border border-primary-container/40 text-primary-soft text-[11px] font-semibold">
                            Owner
                          </span>
                        ) : row.role === "auditor" ? (
                          <span className="px-2 py-0.5 rounded-full bg-secondary-container/20 border border-secondary-emerald/40 text-secondary-emerald text-[11px] font-semibold">
                            Auditor
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-surface-container border border-surface-container-highest text-on-surface-variant text-[11px] font-semibold">
                            Customer
                          </span>
                        )}
                        {row.is_demo && (
                          <span className="px-2 py-0.5 rounded-full bg-surface-container-high border border-surface-container-highest text-on-surface-variant text-[11px] font-semibold">
                            Demo
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      {row.account_exists ? (
                        <span className="inline-flex items-center gap-1.5 text-secondary-emerald font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
                          Exists
                        </span>
                      ) : (
                        <span className="text-on-surface-variant">Not created</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {row.mfa_enrolled ? (
                        <span className="inline-flex items-center gap-1.5 text-secondary-emerald font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
                          Set up
                        </span>
                      ) : (
                        <span className="text-alert-amber font-medium">Not set up</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 tabular-nums">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-on-surface">{lastLedgerText}</span>
                        <InactivityBadge status={inactivityStatus} />
                      </div>
                    </td>
                    <td className="py-3 pr-4 tabular-nums text-on-surface-variant">
                      {lastSignInText}
                    </td>
                    <td className="py-3 text-right">
                      {allowReset ? (
                        <button
                          type="button"
                          onClick={() => setResetTarget(row)}
                          disabled={isPending}
                          className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-xs font-semibold text-on-surface transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Reset Authenticator
                        </button>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-surface-container text-[11px] text-on-surface-variant">
                          {row.is_owner || row.role === "auditor" ? "Protected" : "No login yet"}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {initialUsers.map((row) => {
            const allowReset = canResetRow(row);
            const inactivityStatus = getInactivityStatus(row, now);
            const lastLedgerText = formatActivityDateRelative(row.last_ledger_update_at, now);
            const lastSignInText = formatActivityDateRelative(row.last_sign_in_at, now);
            return (
              <div
                key={row.id}
                className="p-3.5 rounded-xl bg-surface-container border border-surface-container-highest/60 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-on-surface truncate">
                      {row.display_name || "—"}
                    </div>
                    <div className="font-mono text-[11px] text-on-surface-variant truncate">
                      {row.email}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {row.is_owner ? (
                      <span className="px-2 py-0.5 rounded-full bg-primary-container/20 border border-primary-container/40 text-primary-soft text-[10px] font-semibold">
                        Owner
                      </span>
                    ) : row.role === "auditor" ? (
                      <span className="px-2 py-0.5 rounded-full bg-secondary-container/20 border border-secondary-emerald/40 text-secondary-emerald text-[10px] font-semibold">
                        Auditor
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-surface-container-low border border-surface-container-highest text-on-surface-variant text-[10px] font-semibold">
                        Customer
                      </span>
                    )}
                    {row.is_demo && (
                      <span className="px-2 py-0.5 rounded-full bg-surface-container-high border border-surface-container-highest text-on-surface-variant text-[10px] font-semibold">
                        Demo
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-surface-container-highest/40">
                  <span className="text-on-surface-variant">
                    Account:{" "}
                    <strong className="text-on-surface">
                      {row.account_exists ? "Exists" : "Not created"}
                    </strong>
                  </span>
                  <span className="text-on-surface-variant">
                    2FA:{" "}
                    <strong className={row.mfa_enrolled ? "text-secondary-emerald" : "text-alert-amber"}>
                      {row.mfa_enrolled ? "Set up" : "Not set up"}
                    </strong>
                  </span>
                </div>

                <div className="space-y-1.5 text-[11px] pt-1.5 border-t border-surface-container-highest/40 tabular-nums">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-on-surface-variant">Last ledger update:</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <strong className="text-on-surface">{lastLedgerText}</strong>
                      <InactivityBadge status={inactivityStatus} />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-on-surface-variant">Last sign-in:</span>
                    <strong className="text-on-surface">{lastSignInText}</strong>
                  </div>
                </div>

                {allowReset && (
                  <button
                    type="button"
                    onClick={() => setResetTarget(row)}
                    disabled={isPending}
                    className="w-full min-h-10 rounded-lg bg-surface-container-high border border-surface-container-highest text-xs font-semibold text-on-surface hover:brightness-110 cursor-pointer disabled:opacity-50"
                  >
                    Reset Authenticator
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Append-Only Owner Audit Log */}
      <section className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-md">
        <div className="mb-4">
          <h2 className="text-base font-bold text-on-surface tracking-tight">Recent Owner Actions</h2>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Append-only security audit log recording friend provisioning and authenticator resets.
          </p>
        </div>

        {initialActions.length === 0 ? (
          <p className="text-xs text-on-surface-variant py-4">No owner actions logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-surface-container-highest/70 text-[11px] uppercase tracking-wider text-on-surface-variant">
                  <th className="py-2 pr-4 font-semibold">When (IST)</th>
                  <th className="py-2 pr-4 font-semibold">Action</th>
                  <th className="py-2 font-semibold">Target Email</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-highest/40">
                {initialActions.map((act) => (
                  <tr key={act.id}>
                    <td className="py-2.5 pr-4 text-on-surface-variant whitespace-nowrap">
                      {formatDateTimeIST(act.created_at)}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-on-surface">
                      {act.action === "add_friend" ? "Added friend" : "Reset authenticator"}
                    </td>
                    <td className="py-2.5 font-mono text-on-surface-variant">{act.target_email}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* One-Time Temporary Password Modal */}
      {oneTimeCreds && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="temp-creds-title"
        >
          <div className="w-full max-w-md rounded-md border border-hairline bg-surface p-6 shadow-dialog space-y-4">
            <div className="space-y-1.5">
              <span className="bh-badge-positive text-[11px]">
                Friend Account Created
              </span>
              <h3 id="temp-creds-title" className="text-lg font-semibold text-foreground">
                Save Temporary Password Now
              </h3>
              <p className="text-xs text-muted leading-relaxed">
                This temporary password is shown <strong className="text-foreground">once only</strong>{" "}
                and is never stored or logged. Share it privately with{" "}
                <strong className="text-foreground">{oneTimeCreds.displayName}</strong>; they will be
                required to set their own password right after scanning 2FA.
              </p>
            </div>

            <div className="rounded-md border border-hairline bg-surface-alt p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Email</span>
                <span className="font-mono text-foreground select-all">{oneTimeCreds.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Temporary Password</span>
                <span className="font-mono font-bold text-accent select-all">
                  {oneTimeCreds.temporaryPassword}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
              <button
                type="button"
                onClick={handleCopyCredentials}
                className="bh-btn-secondary min-h-10 text-xs"
              >
                {copiedCreds ? "Copied!" : "Copy Credentials"}
              </button>
              <button
                type="button"
                onClick={closeCredentialsModal}
                className="bh-btn-primary min-h-10 text-xs"
              >
                I&apos;ve saved it — Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Authenticator Reset Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-mfa-title"
        >
          <div className="w-full max-w-md rounded-md border border-hairline bg-surface p-6 shadow-dialog space-y-4">
            <div className="space-y-2">
              <h3 id="reset-mfa-title" className="text-lg font-semibold text-foreground">
                Reset Two-Factor Authenticator?
              </h3>
              <p className="text-xs text-muted leading-relaxed">
                This will remove all two-factor authenticator factors and sign{" "}
                <strong className="text-foreground">{resetTarget.display_name || resetTarget.email}</strong>{" "}
                ({resetTarget.email}) out of all active sessions. On their next sign-in, they will
                set up a new authenticator QR code.
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                disabled={isPending}
                className="bh-btn-secondary min-h-10 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                disabled={isPending}
                className="min-h-10 px-4 rounded-md bg-negative text-on-indigo-ink text-xs font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {isPending ? "Resetting..." : "Confirm Reset"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
