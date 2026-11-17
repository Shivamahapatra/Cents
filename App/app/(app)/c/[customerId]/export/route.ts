import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { fyBounds, fyOf } from "@/lib/financialYear";
import { isValidDate } from "@/lib/dates";
import { categoryPath } from "@/lib/categories";
import { isUuid } from "@/lib/validation";
import { generateExcelWorkbook } from "@/lib/exportWorkbook";
import { EXPORT_LIMITS, decideExportDeliveryOnLogFailure, sanitizeFileName } from "@/lib/exportUtils";
import {
  CATEGORY_COLUMNS,
  CUSTOMER_COLUMNS,
  INCOME_COLUMNS,
  SETTINGS_COLUMNS,
  TRANSACTION_COLUMNS,
  CA_NOTE_COLUMNS,
  type CategoryRow,
  type CustomerRow,
  type IncomeRow,
  type PeriodTotalRow,
  type SettingsRow,
  type TransactionRow,
  type CaNoteRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

interface RouteContext {
  params: Promise<{ customerId: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const session = await getSession();
  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  if (session.role !== "auditor") {
    return new NextResponse("Forbidden: Auditor route.", { status: 403 });
  }

  const { customerId } = await context.params;
  if (!isUuid(customerId)) {
    return new NextResponse("Customer not found or not shared.", { status: 404 });
  }

  // Verify the customer exists and is actively shared with the auditor
  const { data: custData, error: custErr } = await session.supabase
    .from("customers")
    .select(CUSTOMER_COLUMNS)
    .eq("id", customerId)
    .maybeSingle();

  if (custErr || !custData) {
    return new NextResponse("Customer not found or not shared.", { status: 404 });
  }

  const customer = custData as unknown as CustomerRow;
  if (!customer.share_with_ca) {
    return new NextResponse("Customer not found or not shared.", { status: 404 });
  }

  const url = new URL(request.url);
  const fyParam = url.searchParams.get("fy");
  const fromParam = url.searchParams.get("from");
  const toParam = url.searchParams.get("to");

  // Determine period
  let periodLabel: string;
  let startDate: string;
  let endDate: string;

  if (fromParam && toParam && isValidDate(fromParam) && isValidDate(toParam)) {
    startDate = fromParam;
    endDate = toParam;
    periodLabel = `${fromParam}_to_${toParam}`;
  } else {
    const currentFy = fyOf(new Date()).code;
    const selectedFy = fyParam && /^\d{4}-\d{2}$/.test(fyParam) ? fyParam : currentFy;
    const bounds = fyBounds(selectedFy);
    startDate = bounds.start;
    endDate = bounds.end;
    periodLabel = selectedFy;
  }

  // 1. Fetch target customer's settings, categories, and period totals
  const [settingsRes, catsRes, totalsRes] = await Promise.all([
    session.supabase
      .from("settings")
      .select(SETTINGS_COLUMNS)
      .eq("customer_id", customerId)
      .maybeSingle(),
    session.supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .eq("customer_id", customerId),
    session.supabase.rpc("period_totals", {
      p_from: startDate,
      p_to: endDate,
      p_customer_id: customerId,
    }),
  ]);

  const settings = settingsRes.data as unknown as SettingsRow | null;
  const categories = (catsRes.data ?? []) as CategoryRow[];
  const periodTotals = (totalsRes.data ?? []) as unknown as PeriodTotalRow[];

  // 2. Fetch income, transactions, and notes in the date range (including soft-deleted)
  const [incomeRes, txRes, notesRes] = await Promise.all([
    session.supabase
      .from("income")
      .select(INCOME_COLUMNS)
      .eq("customer_id", customerId)
      .gte("entry_date", startDate)
      .lte("entry_date", endDate)
      .order("entry_date", { ascending: false }),
    session.supabase
      .from("transactions")
      .select(TRANSACTION_COLUMNS)
      .eq("customer_id", customerId)
      .gte("entry_date", startDate)
      .lte("entry_date", endDate)
      .order("entry_date", { ascending: false }),
    session.supabase
      .from("ca_notes")
      .select(CA_NOTE_COLUMNS)
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false }),
  ]);

  const income = (incomeRes.data ?? []) as IncomeRow[];
  const transactions = (txRes.data ?? []) as TransactionRow[];
  const notes = (notesRes.data ?? []) as CaNoteRow[];

  // Cap row count check
  if (
    income.length > EXPORT_LIMITS.maxRowsPerSheet ||
    transactions.length > EXPORT_LIMITS.maxRowsPerSheet ||
    notes.length > EXPORT_LIMITS.maxRowsPerSheet ||
    categories.length > EXPORT_LIMITS.maxRowsPerSheet
  ) {
    return new NextResponse(
      "Export limit exceeded (maximum 10,000 rows per sheet). Please select a narrower date range.",
      { status: 400 },
    );
  }

  // 3. Assemble export items
  const catById = new Map<string, CategoryRow>();
  for (const c of categories) {
    catById.set(c.id, c);
  }
  const categoryMap = new Map<string, string>();
  for (const c of categories) {
    categoryMap.set(c.id, categoryPath(c.id, catById));
  }

  // Count notes per entry
  const notesCountByEntry = new Map<string, number>();
  for (const n of notes) {
    const targetId = n.transaction_id ?? n.income_id;
    if (targetId) {
      notesCountByEntry.set(targetId, (notesCountByEntry.get(targetId) ?? 0) + 1);
    }
  }

  // Map entries for quick note reference lookup
  const incomeById = new Map<string, IncomeRow>();
  for (const inc of income) incomeById.set(inc.id, inc);
  const txById = new Map<string, TransactionRow>();
  for (const tx of transactions) txById.set(tx.id, tx);

  const incomeItems = income.map((inc) => ({
    id: inc.id,
    entry_date: inc.entry_date,
    amount_paise: inc.amount_paise,
    tds_paise: inc.tds_paise,
    source: inc.source,
    client: inc.client,
    invoice_number: inc.invoice_number,
    tax_flag: inc.tax_flag,
    note: inc.note,
    deleted_at: inc.deleted_at,
    created_at: inc.updated_at,
    updated_at: inc.updated_at,
    notes_count: notesCountByEntry.get(inc.id) ?? 0,
  }));

  const spendingItems = transactions.map((tx) => ({
    id: tx.id,
    entry_date: tx.entry_date,
    amount_paise: tx.amount_paise,
    category_path: categoryMap.get(tx.category_id) ?? "Unknown",
    tax_flag: tx.tax_flag,
    from_emergency: tx.from_emergency,
    payment_method: tx.payment_method,
    note: tx.note,
    deleted_at: tx.deleted_at,
    created_at: tx.updated_at,
    updated_at: tx.updated_at,
    notes_count: notesCountByEntry.get(tx.id) ?? 0,
  }));

  const noteItems = notes.map((n) => {
    const isInc = Boolean(n.income_id);
    const incTarget = n.income_id ? incomeById.get(n.income_id) : undefined;
    const txTarget = n.transaction_id ? txById.get(n.transaction_id) : undefined;

    return {
      id: n.id,
      created_at: n.created_at,
      target_type: (isInc ? "Income" : "Spending") as "Income" | "Spending",
      target_date: incTarget?.entry_date ?? txTarget?.entry_date ?? "—",
      target_amount_paise: incTarget?.amount_paise ?? txTarget?.amount_paise ?? 0,
      author_label: (n.author_id === customerId ? "Customer" : "Auditor") as "Customer" | "Auditor",
      body: n.body,
      status: n.status,
      reply_to: n.parent_note_id ?? "—",
    };
  });

  const bucketItems = categories.map((c) => ({
    id: c.id,
    name: c.name,
    path: categoryMap.get(c.id) ?? c.name,
    kind_label: c.kind,
    status: c.deleted_at ? `Deleted on ${c.deleted_at.slice(0, 10)}` : "Active",
    sort_order: c.sort_order,
  }));

  const displayName = customer.display_name || "Customer";
  const buffer = await generateExcelWorkbook({
    customerDisplayName: displayName,
    roleLabel: "Auditor",
    periodLabel,
    summaryRows: periodTotals,
    categoryMap,
    incomeItems,
    spendingItems,
    noteItems,
    bucketItems,
  });

  // 4. Log export via RPC
  const counts = {
    income: income.length,
    spending: transactions.length,
    notes: notes.length,
    buckets: categories.length,
  };

  const { error: logErr } = await session.supabase.rpc("log_export", {
    p_customer: customerId,
    p_kind: "workbook",
    p_from: startDate,
    p_to: endDate,
    p_counts: counts,
  });

  if (logErr) {
    console.error("log_export rpc error (auditor)", logErr.message);
    const decision = decideExportDeliveryOnLogFailure("auditor");
    if (!decision.deliverFile) {
      return new NextResponse(decision.errorMessage ?? "Export failed to log.", {
        status: decision.httpStatus ?? 500,
      });
    }
  }

  const sanitizedName = sanitizeFileName(displayName);
  const filename = `Cents_${sanitizedName}_${periodLabel}.xlsx`;

  return new NextResponse(buffer as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
