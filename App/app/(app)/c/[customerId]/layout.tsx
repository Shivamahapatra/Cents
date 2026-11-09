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
        <div className="mx-auto mt-12 max-w-md rounded-xl border border-surface-border bg-surface p-8 text-center shadow-lg">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-surface-border bg-background text-2xl" aria-hidden="true">
            🔒
          </div>
          <h2 className="mb-2 text-base font-semibold">Ledger Unavailable</h2>
          <p className="mb-6 text-sm text-foreground-muted">
            This customer ledger is either not shared with you or does not exist.
          </p>
          <Link
            href="/customers"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover"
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
        <div className="mx-auto mt-12 max-w-md rounded-xl border border-surface-border bg-surface p-8 text-center shadow-lg">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-surface-border bg-background text-2xl" aria-hidden="true">
            🔒
          </div>
          <h2 className="mb-2 text-base font-semibold">Ledger Unavailable</h2>
          <p className="mb-6 text-sm text-foreground-muted">
            This customer ledger is either not shared with you or does not exist.
          </p>
          <Link
            href="/customers"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover"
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
    <div className="flex flex-1 flex-col">
      {/* Active Customer Indicator Bar */}
      <div className="border-b border-surface-border bg-surface-raised/40 px-4 py-2.5 text-xs">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link
              href="/customers"
              className="font-semibold text-blue-400 hover:underline flex items-center gap-1"
            >
              <span>← All Customers</span>
            </Link>
            <span className="text-foreground-muted">/</span>
            <span className="font-semibold text-foreground">{customer.display_name}</span>
            <span className="rounded border border-emerald-500/50 bg-emerald-950/40 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-300">
              Shared with CA
            </span>
          </div>
          <span className="text-foreground-muted text-[11px] hidden sm:inline">
            Read-only auditor view
          </span>
        </div>
      </div>

      {/* Auditor NavLinks scoped to this customer */}
      <NavLinks basePath={`/c/${customerId}`} openNotesCount={openNotesCount} />

      <EntryProvider canEdit={false} categories={categories} sources={[]} methods={[]}>
        <main className="mx-auto w-full max-w-4xl flex-1 p-4 pb-28 sm:p-6 sm:pb-28">
          {children}
        </main>
      </EntryProvider>
    </div>
  );
}

