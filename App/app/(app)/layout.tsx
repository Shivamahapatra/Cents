import Link from "next/link";
import { redirect } from "next/navigation";
import { EntryProvider } from "@/components/EntryProvider";
import { ForcePasswordChangeGate } from "@/components/ForcePasswordChangeGate";
import { NavLinks } from "@/components/NavLinks";
import { PrivacyAcknowledgementGate } from "@/components/PrivacyAcknowledgementGate";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { getSession } from "@/lib/session";
import { needsPasswordChange } from "@/lib/friends";
import { needsPrivacyAck } from "@/lib/privacy";
import { CATEGORY_COLUMNS, type CategoryRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Distinct, non-empty values in first-seen order (most recent first). */
function distinct(values: (string | null)[]): string[] {
  const seen = new Set<string>();
  for (const v of values) if (v && v.trim()) seen.add(v.trim());
  return [...seen].slice(0, 50);
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-surface-container-lowest p-6 text-center text-on-surface">
        <div className="max-w-md rounded-2xl border border-surface-container-highest bg-surface-container p-8 shadow-xl">
          <h1 className="mb-2 text-xl font-bold">Cents Ledger</h1>
          <p className="mb-4 text-sm text-on-surface-variant">
            Application foundation is ready. Environment variables (Supabase URL and Anon Key) are not yet configured.
          </p>
          <p className="text-xs text-on-surface-variant/70">Configure .env.local with credentials to connect your project.</p>
        </div>
      </main>
    );
  }

  const session = await getSession();
  if (!session) redirect("/login");

  const isCustomer = session.role === "customer";
  const customerId = session.customerId;

  // For customers, fetch customer-scoped categories, autocomplete sources & methods, and open notes count
  let categories: CategoryRow[] = [];
  let sources: string[] = [];
  let methods: string[] = [];
  let openNotesCount = 0;
  let showPasswordChangeGate = false;
  let showPrivacyGate = false;

  if (isCustomer && customerId) {
    const [{ data: cats }, sourceRows, methodRows, notesRes] = await Promise.all([
      session.supabase
        .from("categories")
        .select(CATEGORY_COLUMNS)
        .eq("customer_id", customerId),
      session.supabase
        .from("income")
        .select("source")
        .eq("customer_id", customerId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(300),
      session.supabase
        .from("transactions")
        .select("payment_method")
        .eq("customer_id", customerId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(300),
      session.supabase
        .from("ca_notes")
        .select("id", { count: "exact", head: true })
        .eq("customer_id", customerId)
        .is("parent_note_id", null)
        .eq("status", "open")
        .is("deleted_at", null),
    ]);

    categories = (cats ?? []) as CategoryRow[];
    sources = distinct((sourceRows.data ?? []).map((r) => r.source));
    methods = distinct((methodRows.data ?? []).map((r) => r.payment_method));
    openNotesCount = notesRes.count ?? 0;

    showPasswordChangeGate = needsPasswordChange(session.role, session.mustChangePassword);
    showPrivacyGate = needsPrivacyAck(session.role, session.privacyAckAt ?? null);
  }

  return (
    <div className="min-h-screen bg-background text-foreground antialiased relative flex flex-col">
      {isCustomer ? (
        <EntryProvider canEdit={true} categories={categories} sources={sources} methods={methods}>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-primary-container focus:text-on-primary-container focus:text-xs focus:font-semibold focus:shadow-lg"
          >
            Skip to main content
          </a>
          {showPasswordChangeGate ? (
            <ForcePasswordChangeGate />
          ) : showPrivacyGate ? (
            <PrivacyAcknowledgementGate />
          ) : null}

          {/* Responsive Sidebar (Desktop) and Bottom Nav (Mobile) */}
          <NavLinks
            openNotesCount={openNotesCount}
            userEmail={session.user.email}
            displayName={session.displayName}
            role={session.role}
            isOwner={session.isOwner}
            isDemo={session.isDemo}
          />

          {/* Main Shell - shifted on desktop for sidebar */}
          <div className="flex-1 min-w-0 lg:pl-64 xl:pl-72 flex flex-col min-h-screen relative z-10">
            {/* Mobile Top Header */}
            <header className="lg:hidden sticky top-0 w-full z-40 bg-surface border-b border-hairline px-4 h-16 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded bg-surface-raised border border-hairline flex items-center justify-center">
                  <span className="text-accent text-base font-bold leading-none select-none">₹</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-display font-bold text-base text-foreground tracking-tight">Cents</span>
                  <span className="bh-badge">
                    INR
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                {session.isOwner && (
                  <Link
                    href="/friends"
                    className="min-h-11 inline-flex items-center px-3 rounded border border-hairline bg-surface-raised text-xs font-semibold text-accent hover:bg-paper-hover transition-colors"
                  >
                    Friends
                  </Link>
                )}
                <div className="hidden sm:flex bh-badge-positive">
                  <span className="w-1.5 h-1.5 rounded-full bg-positive" />
                  <span>Private</span>
                </div>
                <form action="/auth/signout" method="post">
                  <button
                    type="submit"
                    className="min-h-11 min-w-11 inline-flex items-center justify-center rounded text-foreground-muted hover:text-negative transition-colors cursor-pointer"
                    aria-label="Sign out"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                  </button>
                </form>
              </div>
            </header>

            {/* Desktop Top Header Bar */}
            <header className="hidden lg:flex sticky top-0 h-16 bg-surface border-b border-hairline px-8 items-center justify-between z-30">
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-foreground">
                  {session.displayName ? `Welcome, ${session.displayName}` : "Cents Private Ledger"}
                </span>
                <span className="bh-badge-positive">
                  <span className="w-1.5 h-1.5 rounded-full bg-positive animate-pulse motion-reduce:animate-none" />
                  <span>Private ledger</span>
                </span>
              </div>

              <div className="flex items-center gap-4 text-xs text-foreground-muted">
                <span className="text-xs text-foreground-muted">
                  {session.user.email}
                </span>
                <Link href="/privacy" className="hover:text-foreground transition-colors">
                  Privacy
                </Link>
                {!session.isDemo && (
                  <Link href="/change-password" className="hover:text-foreground transition-colors">
                    Password
                  </Link>
                )}
                <form action="/auth/signout" method="post">
                  <button
                    type="submit"
                    className="text-foreground-muted hover:text-negative font-medium transition-colors cursor-pointer"
                  >
                    Sign Out
                  </button>
                </form>
              </div>
            </header>

            {/* Main Content Area */}
            <main
              id="main-content"
              tabIndex={-1}
              className="flex-1 w-full max-w-6xl mx-auto p-4 pb-24 sm:p-6 sm:pb-28 lg:p-8 lg:pb-12 focus:outline-none"
            >
              {session.isDemo && (
                <div
                  role="status"
                  className="mb-5 bh-toast-warn"
                >
                  <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <span>
                    <strong className="font-semibold">Demo account:</strong>{" "}
                    sample fake data only — resets periodically.
                  </span>
                </div>
              )}
              {children}
            </main>
          </div>
        </EntryProvider>
      ) : (
        /* Auditor navigation is context-driven (handled by /customers and /c/[customerId]/layout) */
        <div className="relative z-10 flex-1 flex flex-col">
          {children}
        </div>
      )}
    </div>
  );
}
