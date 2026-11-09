import Link from "next/link";
import { redirect } from "next/navigation";
import { EntryProvider } from "@/components/EntryProvider";
import { NavLinks } from "@/components/NavLinks";
import { PrivacyAcknowledgementGate } from "@/components/PrivacyAcknowledgementGate";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { getSession } from "@/lib/session";
import { needsPrivacyAck } from "@/lib/privacy";
import { CATEGORY_COLUMNS, CUSTOMER_COLUMNS, type CategoryRow, type CustomerRow } from "@/lib/types";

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
      <main className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center text-foreground">
        <div className="max-w-md rounded-xl border border-surface-border bg-surface p-8 shadow-xl">
          <h1 className="mb-2 text-xl font-bold">Cents Ledger</h1>
          <p className="mb-4 text-sm text-foreground-muted">
            Application foundation is ready. Environment variables (Supabase URL and Anon Key) are not yet configured.
          </p>
          <p className="text-xs text-foreground-muted/70">Configure .env.local with credentials to connect your project.</p>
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
  let showPrivacyGate = false;

  if (isCustomer && customerId) {
    const [{ data: cats }, sourceRows, methodRows, notesRes, custRes] = await Promise.all([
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
      session.supabase
        .from("customers")
        .select(CUSTOMER_COLUMNS)
        .eq("id", customerId)
        .maybeSingle(),
    ]);

    categories = (cats ?? []) as CategoryRow[];
    sources = distinct((sourceRows.data ?? []).map((r) => r.source));
    methods = distinct((methodRows.data ?? []).map((r) => r.payment_method));
    openNotesCount = notesRes.count ?? 0;

    const customerRow = custRes.data as unknown as CustomerRow | null;
    showPrivacyGate = needsPrivacyAck(session.role, customerRow?.privacy_ack_at ?? null);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-surface-border bg-surface px-4 py-3.5">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-bold tracking-tight">Cents</h1>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                isCustomer
                  ? "border-blue-800 bg-blue-950/70 text-blue-300"
                  : "border-slate-700 bg-slate-800 text-slate-300"
              }`}
            >
              {isCustomer
                ? session.displayName
                  ? `Customer (${session.displayName})`
                  : "Customer"
                : "Auditor (read-only)"}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-[200px] truncate text-xs text-foreground-muted sm:inline">
              {session.user.email}
            </span>
            <Link
              href="/privacy"
              className="text-xs text-foreground-muted transition-colors hover:text-foreground"
            >
              Privacy
            </Link>
            <Link
              href="/change-password"
              className="text-xs text-foreground-muted transition-colors hover:text-foreground"
            >
              Password
            </Link>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="text-xs text-red-400 transition-colors hover:text-red-300"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Customer navigation and entry creation controls are active for customers */}
      {isCustomer ? (
        <>
          {showPrivacyGate && <PrivacyAcknowledgementGate />}
          <NavLinks openNotesCount={openNotesCount} />
          <EntryProvider canEdit={true} categories={categories} sources={sources} methods={methods}>
            <main className="mx-auto w-full max-w-4xl flex-1 p-4 pb-28 sm:p-6 sm:pb-28">
              {children}
            </main>
          </EntryProvider>
        </>
      ) : (
        /* Auditor navigation is context-driven (handled by /customers and /c/[customerId]/layout) */
        children
      )}
    </div>
  );
}
