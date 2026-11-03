import Link from "next/link";
import { getSession } from "@/lib/session";

export default async function DashboardPage() {
  const session = await getSession();
  const canEdit = session?.role === "admin";
  const link =
    "inline-flex min-h-11 items-center rounded-lg border border-surface-border px-4 text-sm font-medium hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <div className="mx-auto mt-6 w-full max-w-md rounded-xl border border-surface-border bg-surface p-8 text-center shadow-lg">
      <h2 className="mb-1 text-base font-semibold">No data yet</h2>
      <p className="mx-auto mb-5 max-w-xs text-xs text-foreground-muted">
        {canEdit
          ? "Log your income and spending with the + button. Summaries will appear here in a later phase."
          : "Income and spending recorded by the owner can be reviewed here, read-only."}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/income" className={link}>Income</Link>
        <Link href="/transactions" className={link}>Spending</Link>
        <Link href="/categories" className={link}>Buckets</Link>
      </div>
    </div>
  );
}

