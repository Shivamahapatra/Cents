import { CategoryTree } from "@/components/CategoryTree";
import { getSession } from "@/lib/session";
import { CATEGORY_COLUMNS, type CategoryRow } from "@/lib/types";

export default async function CategoriesPage() {
  const session = await getSession();
  if (!session) return null; // layout redirects logged-out visitors
  const { data, error } = await session.supabase
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .is("deleted_at", null);

  return (
    <section aria-labelledby="buckets-heading">
      <h1 id="buckets-heading" className="mb-1 text-xl font-bold">Buckets</h1>
      <p className="mb-4 text-sm text-foreground-muted">
        Categories for your money, up to 3 levels deep.
        {session.role !== "admin" && " You have read-only access."}
      </p>
      {error ? (
        <p role="alert" className="rounded-lg border border-alert-red/60 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          <span aria-hidden="true">⚠ </span>Could not load buckets. Please refresh.
        </p>
      ) : (
        <CategoryTree categories={(data ?? []) as CategoryRow[]} canEdit={session.role === "admin"} />
      )}
    </section>
  );
}

