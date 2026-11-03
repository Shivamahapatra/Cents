import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  if (!isSupabaseConfigured()) {
    return (
      <main className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md bg-surface border border-surface-border rounded-xl p-8 shadow-xl">
          <h1 className="text-xl font-bold mb-2">Cents Ledger</h1>
          <p className="text-sm text-foreground-muted mb-4">
            Application foundation is ready. Environment variables (Supabase URL and Anon Key) are not yet configured.
          </p>
          <p className="text-xs text-foreground-muted/70">
            Configure .env.local with credentials to connect your project.
          </p>
        </div>
      </main>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Retrieve user role from allowed_users
  const { data: allowedUserData } = await supabase
    .from("allowed_users")
    .select("role")
    .eq("email", user.email?.toLowerCase() || "")
    .maybeSingle();

  const role: string = allowedUserData?.role || "auditor";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Navigation Bar */}
      <header className="border-b border-surface-border bg-surface px-4 py-3.5 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-bold tracking-tight text-foreground">
              Cents
            </h1>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-medium border ${
                role === "admin"
                  ? "bg-blue-950/70 text-blue-300 border-blue-800"
                  : "bg-slate-800 text-slate-300 border-slate-700"
              }`}
            >
              {role === "admin" ? "Admin" : "Auditor"}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-foreground-muted hidden sm:inline truncate max-w-[200px]">
              {user.email}
            </span>
            <Link
              href="/change-password"
              className="text-xs text-foreground-muted hover:text-foreground transition-colors"
            >
              Password
            </Link>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="text-xs text-red-400 hover:text-red-300 transition-colors"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 flex flex-col items-center justify-center">
        <div className="w-full max-w-md bg-surface border border-surface-border rounded-xl p-8 text-center shadow-lg">
          <div className="w-12 h-12 rounded-full bg-surface-raised border border-surface-border flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-6 h-6 text-foreground-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>
          <h2 className="text-base font-semibold text-foreground mb-1">
            No data yet
          </h2>
          <p className="text-xs text-foreground-muted max-w-xs mx-auto">
            Transactions, income records, and bucket summaries will appear here once recorded in Phase 2.
          </p>
        </div>
      </main>
    </div>
  );
}

