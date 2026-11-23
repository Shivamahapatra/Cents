"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { completeRequiredPasswordChange } from "@/app/actions/settings";

export function ForcePasswordChangeGate() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 10) {
      setError("Password must be at least 10 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    startTransition(async () => {
      const res = await completeRequiredPasswordChange(password, confirmPassword);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setPassword("");
      setConfirmPassword("");
      router.refresh();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-pw-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-surface-container-highest bg-surface-container p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-container/20 border border-primary-container/40 px-3 py-1 text-xs font-semibold text-primary-soft">
            Action Required
          </span>
          <h2 id="force-pw-title" className="text-xl font-bold tracking-tight text-on-surface">
            Set Your Personal Password
          </h2>
          <p className="text-xs leading-relaxed text-on-surface-variant">
            Your account was created with a one-time temporary password. Choose a new password (at
            least 10 characters) that only you know before continuing to your ledger.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-alert-red/60 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2"
          >
            <svg
              className="w-4 h-4 text-alert-red shrink-0 mt-0.5"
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
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="required-new-password"
              className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              New Password
            </label>
            <input
              id="required-new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary-container text-sm"
              placeholder="At least 10 characters"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="required-confirm-password"
              className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              Confirm New Password
            </label>
            <input
              id="required-confirm-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary-container text-sm"
              placeholder="Re-enter your new password"
            />
          </div>

          <button
            type="submit"
            disabled={pending}
            className="w-full min-h-11 rounded-xl bg-primary-container px-4 text-sm font-semibold text-on-primary-container shadow-[0_0_16px_rgba(37,99,235,0.35)] hover:brightness-110 disabled:opacity-60 cursor-pointer"
          >
            {pending ? "Updating Password..." : "Save New Password"}
          </button>
        </form>

        <div className="pt-2 border-t border-surface-container-highest/50 text-center">
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="text-xs text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
