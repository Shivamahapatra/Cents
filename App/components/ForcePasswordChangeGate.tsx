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
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-pw-title"
    >
      <div className="w-full max-w-md rounded-md border border-hairline bg-surface p-6 sm:p-7 shadow-dialog space-y-5">
        <div className="space-y-2">
          <span className="bh-badge-indigo">
            Action Required
          </span>
          <h2 id="force-pw-title" className="text-xl font-semibold tracking-tight text-foreground">
            Set Your Personal Password
          </h2>
          <p className="text-xs leading-relaxed text-muted">
            Your account was created with a one-time temporary password. Choose a new password (at
            least 10 characters) that only you know before continuing to your ledger.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="bh-toast-error flex items-start gap-2"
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
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="required-new-password"
              className="block text-[11px] font-semibold uppercase tracking-wider text-muted"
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
              className="bh-input text-sm"
              placeholder="At least 10 characters"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="required-confirm-password"
              className="block text-[11px] font-semibold uppercase tracking-wider text-muted"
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
              className="bh-input text-sm"
              placeholder="Re-enter your new password"
            />
          </div>

          <button
            type="submit"
            disabled={pending}
            className="bh-btn-primary w-full text-sm"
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
