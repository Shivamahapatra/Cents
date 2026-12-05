import Link from "next/link";
import { redirect } from "next/navigation";
import { EntryProvider } from "@/components/EntryProvider";
import { NavLinks } from "@/components/NavLinks";
import { getCustomer } from "@/app/actions/customers";
import { getOpenNotesCount } from "@/app/actions/notes";
import { getSession } from "@/lib/session";
import { CATEGORY_COLUMNS, type CategoryRow } from "@/lib/types";
import { isUuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface Props {
  children: React.ReactNode;
  params: Promise<{ customerId: string }>;
}

export default async function CustomerLedgerLayout({ children, params }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const { customerId } = await params;

  if (!isUuid(customerId)) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 p-4 pb-28 sm:p-6 sm:pb-28">
        <div className="bh-card mx-auto mt-12 max-w-md p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-md border border-hairline bg-surface-alt text-muted" aria-hidden="true">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="mb-2 text-base font-semibold text-foreground">Ledger Unavailable</h2>
          <p className="mb-6 text-sm text-muted">
            This customer ledger is either not shared with you or does not exist.
          </p>
          <Link
            href="/customers"
            className="bh-btn-primary"
          >
            ← Back to All Customers
          </Link>
        </div>
      </main>
    );
  }

  const [custRes, notesRes, catsRes] = await Promise.all([
    getCustomer(customerId),
    getOpenNotesCount(customerId),
    session.supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .eq("customer_id", customerId),
  ]);

  if (!custRes.ok || !custRes.customer) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 p-4 pb-28 sm:p-6 sm:pb-28">
        <div className="bh-card mx-auto mt-12 max-w-md p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-md border border-hairline bg-surface-alt text-muted" aria-hidden="true">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="mb-2 text-base font-semibold text-foreground">Ledger Unavailable</h2>
          <p className="mb-6 text-sm text-muted">
            This customer ledger is either not shared with you or does not exist.
          </p>
          <Link
            href="/customers"
            className="bh-btn-primary"
          >
            ← Back to All Customers
          </Link>
        </div>
      </main>
    );
  }

  const customer = custRes.customer;
  const openNotesCount = notesRes.ok ? notesRes.count : 0;
  const categories = (catsRes.data ?? []) as CategoryRow[];

  return (
    <div className="flex flex-1 flex-col min-h-screen">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-md focus:bg-accent focus:text-on-indigo-ink focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      {/* Auditor NavLinks scoped to this client */}
      <NavLinks
        basePath={`/c/${customerId}`}
        openNotesCount={openNotesCount}
        role="auditor"
        displayName={session.displayName || "Khanak (Auditor)"}
        userEmail={session.user.email}
        clientName={customer.display_name}
      />

      {/* Main shell offset for desktop sidebar and mobile bottom nav */}
      <div className="flex-1 min-w-0 lg:pl-64 xl:pl-72 flex flex-col min-h-screen relative z-10">
        {/* Mobile Top Header for Auditor */}
        <header className="lg:hidden sticky top-0 w-full z-40 bg-surface border-b border-hairline px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/customers"
              className="text-accent hover:underline min-h-11 px-2 text-xs font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              <span>Clients</span>
            </Link>
            <span className="text-muted text-xs">/</span>
            <span className="font-semibold text-sm text-foreground truncate">
              {customer.display_name}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="bh-badge-positive text-[10px]">
              Read-Only
            </span>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-md text-muted hover:text-negative transition-colors cursor-pointer"
                aria-label="Sign out"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </button>
            </form>
          </div>
        </header>

        {/* Desktop Top Header Bar for Auditor */}
        <header className="hidden lg:flex sticky top-0 h-16 bg-surface border-b border-hairline px-8 items-center justify-between z-30">
          <div className="flex items-center gap-3">
            <Link
              href="/customers"
              className="text-xs text-accent hover:underline font-semibold flex items-center gap-1"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              <span>All Clients</span>
            </Link>
            <span className="text-border-strong">/</span>
            <span className="text-sm font-semibold text-foreground">
              {customer.display_name}
            </span>
            <span className="bh-badge-positive">
              <span className="w-1.5 h-1.5 rounded-full bg-positive" aria-hidden="true" />
              <span>Shared with CA</span>
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs text-muted">
            <span className="bh-badge-positive text-[11px]">
              Auditor (Read-Only)
            </span>
            <span className="text-[11px] text-muted">
              {session.user.email}
            </span>
            <Link href="/privacy" className="hover:text-foreground transition-colors">
              Privacy
            </Link>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="text-negative hover:underline font-medium transition-colors cursor-pointer"
              >
                Sign Out
              </button>
            </form>
          </div>
        </header>

        <EntryProvider canEdit={false} categories={categories} sources={[]} methods={[]}>
          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 w-full max-w-6xl mx-auto p-4 pb-24 sm:p-6 sm:pb-28 lg:p-8 lg:pb-12 focus:outline-none"
          >
            {children}
          </main>
        </EntryProvider>
      </div>
    </div>
  );
}
