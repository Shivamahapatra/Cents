import Link from "next/link";
import { redirect } from "next/navigation";
import { EntryProvider } from "@/components/EntryProvider";
import { NavLinks } from "@/components/NavLinks";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { getSession } from "@/lib/session";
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

  const role = session.role ?? "auditor"; // unknown accounts are treated as read-only
  const canEdit = session.role === "admin";

  const [{ data: cats }, sourceRows, methodRows, notesRes] = await Promise.all([
    session.supabase.from("categories").select(CATEGORY_COLUMNS),
    canEdit
      ? session.supabase.from("income").select("source").is("deleted_at", null).order("created_at", { ascending: false }).limit(300)
      : Promise.resolve({ data: [] as { source: string }[] }),
    canEdit
      ? session.supabase.from("transactions").select("payment_method").is("deleted_at", null).order("created_at", { ascending: false }).limit(300)
      : Promise.resolve({ data: [] as { payment_method: string | null }[] }),
    session.supabase
      .from("ca_notes")
      .select("id", { count: "exact", head: true })
      .is("parent_note_id", null)
      .eq("status", "open")
      .is("deleted_at", null),
  ]);

  const categories = (cats ?? []) as CategoryRow[];
  const sources = distinct((sourceRows.data ?? []).map((r) => r.source));
  const methods = distinct((methodRows.data ?? []).map((r) => r.payment_method));
  const openNotesCount = notesRes.count ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-surface-border bg-surface px-4 py-3.5">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-bold tracking-tight">Cents</h1>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                role === "admin" ? "border-blue-800 bg-blue-950/70 text-blue-300" : "border-slate-700 bg-slate-800 text-slate-300"
              }`}
            >
              {role === "admin" ? "Admin" : "Auditor (read-only)"}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-[200px] truncate text-xs text-foreground-muted sm:inline">{session.user.email}</span>
            <Link href="/change-password" className="text-xs text-foreground-muted transition-colors hover:text-foreground">
              Password
            </Link>
            <form action="/auth/signout" method="post">
              <button type="submit" className="text-xs text-red-400 transition-colors hover:text-red-300">
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>
      <NavLinks openNotesCount={openNotesCount} />

      <EntryProvider canEdit={canEdit} categories={categories} sources={sources} methods={methods}>
        <main className="mx-auto w-full max-w-4xl flex-1 p-4 pb-28 sm:p-6 sm:pb-28">{children}</main>
      </EntryProvider>
    </div>
  );
}

