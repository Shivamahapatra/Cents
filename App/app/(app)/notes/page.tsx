import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getInboxNotes } from "@/app/actions/notes";
import { NotesList } from "./NotesList";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ status?: string }>;
}

export default async function NotesPage({ searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const params = await searchParams;
  const statusParam = params?.status === "resolved" ? "resolved" : params?.status === "all" ? "all" : "open";

  const res = await getInboxNotes(statusParam);
  const items = res.ok ? res.items : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-on-surface">Audit Remarks & Notes</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Communications and queries between Auditor and Customer regarding ledger vouchers.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs text-on-surface-variant font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
            <span>Private ledger</span>
          </span>
        </div>
      </div>

      <NotesList
        initialItems={items}
        currentUserId={session.user.id}
        role="customer"
        currentStatus={statusParam}
        basePath="/notes"
        ledgerBasePath="/ledger"
      />
    </div>
  );
}
