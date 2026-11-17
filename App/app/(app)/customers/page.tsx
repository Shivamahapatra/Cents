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
    <div className="min-h-screen flex flex-col bg-surface-container-lowest text-on-surface antialiased">
      {/* Auditor Header Bar */}
      <header className="sticky top-0 h-16 bg-surface-container-lowest/80 backdrop-blur-xl border-b border-surface-container-highest/60 px-4 sm:px-8 flex items-center justify-between z-30">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-surface-container border border-surface-container-highest flex items-center justify-center shadow-md">
            <span className="text-primary-soft text-base font-bold select-none leading-none">¢</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-base text-on-surface tracking-tight">Cents</span>
            <span className="px-2 py-0.5 rounded-full bg-surface-container border border-surface-container-highest text-secondary-emerald text-[11px] font-semibold">
              Auditor Portal
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 text-xs text-on-surface-variant">
          <span className="hidden sm:inline font-mono text-[11px] text-outline-border">
            {session.user.email}
          </span>
          <Link href="/privacy" className="hover:text-on-surface transition-colors">
            Privacy
          </Link>
          <Link href="/change-password" className="hover:text-on-surface transition-colors">
            Password
          </Link>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="text-red-400 hover:text-red-300 font-medium transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </form>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-24 sm:p-6 sm:pb-28 lg:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-container-highest/60 pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-on-surface">Client Ledgers</h1>
            <p className="text-xs text-on-surface-variant sm:text-sm">
              Select a customer below to review their vouchers, balances, and audit remarks.
            </p>
          </div>
          <span className="rounded-full border border-secondary-emerald/40 bg-secondary-emerald/10 px-3 py-1 text-xs font-semibold text-secondary-emerald">
            Auditor Mode (Read-Only)
          </span>
        </div>

        {customers.length === 0 ? (
          <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-12 text-center shadow-sm">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-surface-container-highest bg-surface-container text-2xl" aria-hidden="true">
              📂
            </div>
            <h2 className="text-base font-bold text-on-surface">
              No Customer Ledgers Available
            </h2>
            <p className="mx-auto mt-1 max-w-sm text-xs text-on-surface-variant sm:text-sm">
              No customer has shared their ledger with you yet.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
            {customers.map((c) => (
              <Link
                key={c.id}
                href={`/c/${c.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-surface-container-highest/60 bg-surface-container-low p-5 shadow-sm transition-all hover:border-primary-soft/60 hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Customer
                    </span>
                    <span className="rounded-full border border-secondary-emerald/40 bg-secondary-emerald/10 px-2 py-0.5 text-[10px] font-semibold text-secondary-emerald">
                      Shared
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-on-surface group-hover:text-primary-soft transition-colors">
                    {c.display_name}
                  </h2>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-surface-container-highest/40 pt-3 text-xs text-primary-soft group-hover:underline">
                  <span>Open ledger →</span>
                  <span className="text-on-surface-variant text-[11px]">Review vouchers</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
