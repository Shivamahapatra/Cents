import Link from "next/link";

export const dynamic = "force-static";

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 py-6 text-foreground">
      <div className="space-y-2 border-b border-surface-border pb-5">
        <h1 className="text-2xl font-bold tracking-tight">Privacy Notice & How Cents Works</h1>
        <p className="text-sm text-foreground-muted">
          Clear, plain-language transparency about your financial records, access boundaries, and our technical architecture.
        </p>
      </div>

      {/* 1. What data is stored */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">1. What Data Is Stored</h2>
        <p className="text-sm leading-relaxed text-foreground-muted">
          Cents stores only the financial records and settings you choose to enter into the app:
        </p>
        <ul className="list-inside list-disc space-y-1.5 text-sm text-foreground-muted">
          <li>
            <strong className="text-foreground">Profile & Settings:</strong> Your chosen display name, tracking start month, opening balance, safety floor, warning buffer, and emergency fund target.
          </li>
          <li>
            <strong className="text-foreground">Income & Inflows:</strong> Dates, amounts in paise/rupees, source names, client names, invoice numbers, tax classification flags (business, personal, unsure), and any notes you write.
          </li>
          <li>
            <strong className="text-foreground">Transactions & Outflows:</strong> Dates, amounts, category classifications, payment methods, tax classification flags, emergency fund usage flags, and notes.
          </li>
          <li>
            <strong className="text-foreground">Categories / Buckets:</strong> Names and parent structures you create to group your expenses and savings.
          </li>
          <li>
            <strong className="text-foreground">CA Review Notes:</strong> Questions, replies, and status flags exchanged with your Chartered Accountant (Khanak).
          </li>
          <li>
            <strong className="text-foreground">Audit & Export History:</strong> An immutable record of updates to your entries and a log of every workbook or data export generated.
          </li>
          <li>
            <strong className="text-foreground">Owner Administrative Audit Log:</strong> An append-only security log (<code className="text-xs">owner_actions</code>) that records when the owner provisions an account or resets a customer&apos;s two-factor authenticator, retaining the target email address and timestamp for audit history.
          </li>
        </ul>
        <p className="text-sm text-foreground-muted">
          Cents <span className="font-semibold text-foreground">never</span> asks for, stores, or handles credit card numbers, bank account numbers, passwords to financial institutions, or PAN/Aadhaar numbers.
        </p>
      </section>

      {/* 2. Who sees it */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">2. Who Has Access to Your Data</h2>
        <div className="space-y-3 text-sm text-foreground-muted">
          <p>
            <strong className="text-foreground">You (Customer):</strong> You have direct access to view, add, update, and soft-delete your own income, transactions, and settings. You can never see or access another customer’s data.
          </p>
          <p>
            <strong className="text-foreground">Your Chartered Accountant (Khanak):</strong> Khanak has read-only access to your financial records (ledgers, summaries, dashboards) and can post review notes <em>only when you enable &quot;Share my records with the CA&quot;</em> in your Settings. She cannot add, edit, or delete your financial transactions.
          </p>
          <p>
            <strong className="text-foreground">Platform Administrator & Host (Sneha):</strong> Sneha operates the server, Supabase database, and hosting infrastructure. As the database owner, Sneha holds administrative technical access required to perform database migrations, execute manual backups, and run customer deletion scripts upon request.
          </p>
        </div>
      </section>

      {/* 3. Sharing controls */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">3. Sharing Controls</h2>
        <p className="text-sm leading-relaxed text-foreground-muted">
          You can toggle <strong className="text-foreground">&quot;Share my records with the CA&quot;</strong> on or off at any time in your Settings. When turned off, the CA cannot view your ledger, dashboard, categories, or summary. You retain full control over CA visibility.
        </p>
      </section>

      {/* 4. Export logging & your data rights */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">4. Export Logging & Your Data Rights</h2>
        <p className="text-sm leading-relaxed text-foreground-muted">
          Whenever you or the CA download an Excel workbook or complete JSON data dump of your records, an entry is permanently written to your <strong className="text-foreground">Export Log</strong> recording who generated the export, the exact period, and row counts. You can review your export log at any time in Settings.
        </p>
        <p className="text-sm leading-relaxed text-foreground-muted">
          You can download a complete copy of all your records as a single structured JSON file at any time from Settings under &quot;Download all my data&quot;.
        </p>
      </section>

      {/* 5. Backups & retention */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">5. Backups & Data Retention</h2>
        <p className="text-sm leading-relaxed text-foreground-muted">
          Backups of the database are performed manually by Sneha on a weekly schedule using encrypted pg_dump snapshots stored offline. Automated third-party cloud backups are not utilized.
        </p>
      </section>

      {/* 6. Account and data deletion */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">6. Data Deletion</h2>
        <p className="text-sm leading-relaxed text-foreground-muted">
          To remove your data or close your account, contact Sneha directly. Two options are supported:
        </p>
        <ul className="list-inside list-disc space-y-1 text-sm text-foreground-muted">
          <li>
            <strong className="text-foreground">Complete account removal:</strong> Permanently purges your auth user account, profile, categories, entries, notes, change logs, and export logs from the database. Note that append-only entries in the owner&apos;s security log (<code className="text-xs">owner_actions</code>) retain the target email address and action timestamp for audit integrity.
          </li>
          <li>
            <strong className="text-foreground">Ledger wipe:</strong> Wipes all financial entries and notes while preserving your login account and category structure.
          </li>
        </ul>
      </section>

      {/* 7. Zero tracking & analytics */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">7. Zero Tracking, Ads, or Analytics</h2>
        <p className="text-sm leading-relaxed text-foreground-muted">
          Cents contains <strong className="text-foreground">zero tracking scripts, third-party analytics, beacons, advertisements, or external CDNs</strong>. All fonts and icons are self-hosted locally within the application bundle. We do not sell, rent, or share your financial data with any third parties under any circumstances.
        </p>
      </section>

      <div className="pt-6 border-t border-surface-border">
        <Link
          href="/settings"
          className="text-xs font-semibold text-blue-400 hover:underline"
        >
          ← Back to Settings
        </Link>
      </div>
    </div>
  );
}

