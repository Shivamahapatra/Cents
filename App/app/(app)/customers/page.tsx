import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getSharedCustomers } from "@/app/actions/customers";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const res = await getSharedCustomers();
  const customers = res.ok ? res.customers : [];

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-4 pb-28 sm:p-6 sm:pb-28 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Client Ledgers</h1>
          <p className="text-xs text-foreground-muted sm:text-sm">
            Select a customer below to review their vouchers, balances, and audit remarks.
          </p>
        </div>
        <span className="rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-300">
          Auditor Mode
        </span>
      </div>

      {customers.length === 0 ? (
        <div className="rounded-xl border border-surface-border bg-surface p-12 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-surface-border bg-background text-2xl" aria-hidden="true">
            📂
          </div>
          <h2 className="text-base font-semibold text-foreground">
            No Customer Ledgers Available
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-xs text-foreground-muted sm:text-sm">
            No customer has shared their ledger with you yet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {customers.map((c) => (
            <Link
              key={c.id}
              href={`/c/${c.id}`}
              className="group flex flex-col justify-between rounded-xl border border-surface-border bg-surface p-5 shadow-sm transition-all hover:border-accent hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                    Customer
                  </span>
                  <span className="rounded border border-emerald-500/50 bg-emerald-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Shared
                  </span>
                </div>
                <h2 className="mt-2 text-lg font-bold text-foreground group-hover:text-accent">
                  {c.display_name}
                </h2>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-surface-border pt-3 text-xs text-blue-400 group-hover:underline">
                <span>Open ledger →</span>
                <span className="text-foreground-muted group-hover:text-foreground">Review vouchers</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}

