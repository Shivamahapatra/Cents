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
      <div>
        <h1 className="text-xl font-bold tracking-tight">Audit Notes & Remarks</h1>
        <p className="text-xs text-foreground-muted sm:text-sm">
          Communications and questions between Auditor and Customer regarding ledger vouchers.
        </p>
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
