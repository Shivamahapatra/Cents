import { redirect } from "next/navigation";
import { CategoryTree } from "@/components/CategoryTree";
import { getSession } from "@/lib/session";
import { CATEGORY_COLUMNS, type CategoryRow } from "@/lib/types";
import { isUuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ customerId: string }>;
}

export default async function AuditorCategoriesPage({ params }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const { customerId } = await params;
  if (!isUuid(customerId)) redirect("/customers");

  const { data, error } = await session.supabase
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .eq("customer_id", customerId)
    .is("deleted_at", null);

  return (
    <section aria-labelledby="buckets-heading" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 id="buckets-heading" className="text-xl font-bold tracking-tight text-on-surface">Categories & Buckets</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Allocation hierarchy configured for this client, up to 3 levels deep.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs text-secondary-emerald font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
            <span>Auditor (Read-Only)</span>
          </span>
        </div>
      </div>
      {error ? (
        <div role="alert" className="rounded-xl border border-alert-red/70 bg-red-950/40 p-3 text-xs text-red-200 flex items-center gap-2">
          <span aria-hidden="true">⚠</span>
          <span>Could not load buckets. Please refresh.</span>
        </div>
      ) : (
        <CategoryTree categories={(data ?? []) as CategoryRow[]} canEdit={false} />
      )}
    </section>
  );
}

