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
    <section aria-labelledby="buckets-heading">
      <div className="mb-1 flex items-center justify-between">
        <h1 id="buckets-heading" className="text-xl font-bold">Buckets</h1>
        <span className="rounded border border-surface-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground-muted">
          Read-only
        </span>
      </div>
      <p className="mb-4 text-sm text-foreground-muted">
        Categories configured for this customer, up to 3 levels deep. You have read-only access.
      </p>
      {error ? (
        <p role="alert" className="rounded-lg border border-alert-red/60 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          <span aria-hidden="true">⚠ </span>Could not load buckets. Please refresh.
        </p>
      ) : (
        <CategoryTree categories={(data ?? []) as CategoryRow[]} canEdit={false} />
      )}
    </section>
  );
}

