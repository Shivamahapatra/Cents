import { redirect } from "next/navigation";
import { MonthlyEntriesView } from "@/components/MonthlyEntriesView";
import { currentMonthIST, isValidMonth, monthBounds } from "@/lib/dates";
import { getSession } from "@/lib/session";
import { INCOME_COLUMNS, type IncomeRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function IncomePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; deleted?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const params = await searchParams;
  const month = params.month && isValidMonth(params.month) ? params.month : currentMonthIST();
  const showDeleted = params.deleted === "1";
  const { start, end } = monthBounds(month);

  let query = session.supabase
    .from("income")
    .select(INCOME_COLUMNS)
    .eq("customer_id", session.customerId)
    .gte("entry_date", start)
    .lt("entry_date", end)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (!showDeleted) query = query.is("deleted_at", null);

  const { data, error } = await query;
  const rows = (data ?? []) as unknown as IncomeRow[];

  return (
    <MonthlyEntriesView
      kind="income"
      month={month}
      basePath="/income"
      showDeleted={showDeleted}
      canToggleDeleted={true}
      canEdit={true}
      error={Boolean(error)}
      rows={rows}
    />
  );
}
