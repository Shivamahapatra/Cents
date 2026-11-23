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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-surface-border bg-surface p-6 shadow-2xl">
        <div className="space-y-3">
          <span className="inline-block rounded-full bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-400">
            Welcome to Cents
          </span>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Privacy Notice & Data Agreement
          </h2>
          <p className="text-sm leading-relaxed text-foreground-muted">
            Before using Cents, please review how your financial data is stored, protected, and shared:
          </p>
        </div>

        <div className="my-5 space-y-3 rounded-xl border border-surface-border bg-background/50 p-4 text-xs text-foreground-muted">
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

        <div className="mb-6 text-xs text-foreground-muted">
          Read the complete policy anytime at{" "}
          <Link href="/privacy" target="_blank" className="text-blue-400 hover:underline">
            /privacy (opens in new tab)
          </Link>
          .
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-lg border border-alert-red/60 bg-red-950/40 px-3 py-2 text-xs text-red-200">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleAcknowledge}
            disabled={pending}
            className="min-h-11 w-full rounded-lg bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60 sm:w-auto"
          >
            {pending ? "Saving…" : "I understand and agree"}
          </button>
        </div>
      </div>
    </div>
  );
}

