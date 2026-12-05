import { redirect } from "next/navigation";
import { CategoryTree } from "@/components/CategoryTree";
import { currentMonthIST } from "@/lib/dates";
import { getSession } from "@/lib/session";
import {
  CATEGORY_COLUMNS,
  GOAL_COLUMNS,
  type CategoryRow,
  type GoalRow,
} from "@/lib/types";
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

  const [catsRes, goalsRes] = await Promise.all([
    session.supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .eq("customer_id", customerId)
      .is("deleted_at", null),
    session.supabase
      .from("goals")
      .select(GOAL_COLUMNS)
      .eq("customer_id", customerId)
      .is("deleted_at", null),
  ]);

  const currentMonth = currentMonthIST();

  return (
    <section aria-labelledby="buckets-heading" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 id="buckets-heading" className="text-xl font-bold tracking-tight text-on-surface">
            Categories, Buckets & Goals
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Allocation hierarchy and monthly goals configured for this client, up to 3 levels deep.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="bh-badge-positive">
            <span className="w-1.5 h-1.5 rounded-full bg-positive" aria-hidden="true" />
            <span>Auditor (Read-Only)</span>
          </span>
        </div>
      </div>
      {catsRes.error || goalsRes.error ? (
        <div role="alert" className="bh-toast-error flex items-center gap-2">
          <span className="font-semibold" aria-hidden="true">!</span>
          <span>Could not load buckets. Please refresh.</span>
        </div>
      ) : (
        <CategoryTree
          categories={(catsRes.data ?? []) as CategoryRow[]}
          goals={(goalsRes.data ?? []) as GoalRow[]}
          currentMonth={currentMonth}
          canEdit={false}
        />
      )}
    </section>
  );
}
