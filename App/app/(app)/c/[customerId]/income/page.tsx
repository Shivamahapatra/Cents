import { redirect } from "next/navigation";
import { MonthlyEntriesView } from "@/components/MonthlyEntriesView";
import { currentMonthIST, isValidMonth, monthBounds } from "@/lib/dates";
import { getSession } from "@/lib/session";
import { INCOME_COLUMNS, type IncomeRow } from "@/lib/types";
import { isUuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ customerId: string }>;
  searchParams: Promise<{ month?: string }>;
}

export default async function AuditorIncomePage({ params, searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const { customerId } = await params;
  if (!isUuid(customerId)) redirect("/customers");

  const sParams = await searchParams;
  const month = sParams.month && isValidMonth(sParams.month) ? sParams.month : currentMonthIST();
  const { start, end } = monthBounds(month);

  const { data, error } = await session.supabase
    .from("income")
    .select(INCOME_COLUMNS)
    .eq("customer_id", customerId)
    .gte("entry_date", start)
    .lt("entry_date", end)
    .is("deleted_at", null)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false });

  const rows = (data ?? []) as unknown as IncomeRow[];
  const basePath = `/c/${customerId}/income`;

  return (
    <MonthlyEntriesView
      kind="income"
      month={month}
      basePath={basePath}
      showDeleted={false}
      canToggleDeleted={false}
      canEdit={false}
      error={Boolean(error)}
      rows={rows}
    />
  );
}

