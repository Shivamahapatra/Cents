import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getInboxNotes } from "@/app/actions/notes";
import { isUuid } from "@/lib/validation";
import { NotesList } from "@/app/(app)/notes/NotesList";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ customerId: string }>;
  searchParams: Promise<{ status?: string }>;
}

export default async function AuditorNotesPage({ params, searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const { customerId } = await params;
  if (!isUuid(customerId)) redirect("/customers");

  const sParams = await searchParams;
  const statusParam = sParams?.status === "resolved" ? "resolved" : sParams?.status === "all" ? "all" : "open";

  const res = await getInboxNotes(statusParam, customerId);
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
        role="auditor"
        currentStatus={statusParam}
        basePath={`/c/${customerId}/notes`}
        ledgerBasePath={`/c/${customerId}/ledger`}
      />
    </div>
  );
}
