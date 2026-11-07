import { redirect } from "next/navigation";
import { CategoryTree } from "@/components/CategoryTree";
import { getSession } from "@/lib/session";
import { CATEGORY_COLUMNS, type CategoryRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const { data, error } = await session.supabase
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .eq("customer_id", session.customerId)
    .is("deleted_at", null);

  return (
    <section aria-labelledby="buckets-heading">
      <h1 id="buckets-heading" className="mb-1 text-xl font-bold">Buckets</h1>
      <p className="mb-4 text-sm text-foreground-muted">
        Categories for your money, up to 3 levels deep.
      </p>
      {error ? (
        <p role="alert" className="rounded-lg border border-alert-red/60 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          <span aria-hidden="true">⚠ </span>Could not load buckets. Please refresh.
        </p>
      ) : (
        <CategoryTree categories={(data ?? []) as CategoryRow[]} canEdit={true} />
      )}
    </section>
  );
}
