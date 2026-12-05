"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { acknowledgePrivacyNotice } from "@/app/actions/settings";

export function PrivacyAcknowledgementGate() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleAcknowledge() {
    setError(null);
    startTransition(async () => {
      const res = await acknowledgePrivacyNotice();
      if (!res.ok) {
        setError(res.error);
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-md border border-hairline bg-surface p-6 shadow-dialog">
        <div className="space-y-3">
          <span className="bh-badge-indigo">
            Welcome to Cents
          </span>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Privacy Notice & Data Agreement
          </h2>
          <p className="text-sm leading-relaxed text-muted">
            Before using Cents, please review how your financial data is stored, protected, and shared:
          </p>
        </div>

        <div className="my-5 space-y-3 rounded-md border border-hairline bg-surface-alt p-4 text-xs text-muted">
          <div>
            <strong className="text-foreground">Your Records:</strong> Only you and your chartered accountant (Khanak, when you enable sharing) can view your finances.
          </div>
          <div>
            <strong className="text-foreground">Zero Tracking:</strong> Cents has no third-party scripts, analytics, advertisers, or cookies. All code and fonts are self-hosted.
          </div>
          <div>
            <strong className="text-foreground">Full Ownership:</strong> You can download all your data anytime as an Excel workbook or JSON dump from Settings.
          </div>
          <div>
            <strong className="text-foreground">Technical Administration:</strong> Sneha hosts and maintains the database infrastructure and performs manual encrypted backups. Account creation and authenticator resets are recorded in an append-only security log (<code className="font-mono">owner_actions</code>) keeping the target email for audit.
          </div>
        </div>

        <div className="mb-6 text-xs text-muted">
          Read the complete policy anytime at{" "}
          <Link href="/privacy" target="_blank" className="text-accent font-medium hover:underline">
            /privacy (opens in new tab)
          </Link>
          .
        </div>

        {error && (
          <p role="alert" className="bh-toast-error mb-4 text-xs">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleAcknowledge}
            disabled={pending}
            className="bh-btn-primary w-full text-sm sm:w-auto"
          >
            {pending ? "Saving…" : "I understand and agree"}
          </button>
        </div>
      </div>
    </div>
  );
}

