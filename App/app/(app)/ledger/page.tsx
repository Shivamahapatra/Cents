import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { categoryPath } from "@/lib/categories";
import { fyBounds, fyOf, listFys } from "@/lib/financialYear";
import { getCategoryAndDescendantIds, type LedgerEntry } from "@/lib/ledger";
import {
  CATEGORY_COLUMNS,
  INCOME_COLUMNS,
  SETTINGS_COLUMNS,
  TRANSACTION_COLUMNS,
  type CategoryRow,
  type IncomeRow,
  type SettingsRow,
  type TaxFlag,
  type TransactionRow,
} from "@/lib/types";
import { isValidDate } from "@/lib/dates";
import { loadRecurringLinksForTxIds, postDueRecurringBillsSafe } from "@/lib/recurringServer";
import { escapeLikeWildcards } from "@/lib/validation";
import { LedgerView } from "./LedgerView";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{
    fy?: string;
    from?: string;
    to?: string;
    type?: string;
    category?: string;
    tax?: string;
    emergency?: string;
    open_notes?: string;
    deleted?: string;
    q?: string;
    page?: string;
  }>;
}

export default async function LedgerPage({ searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "auditor") redirect("/customers");
  if (session.role !== "customer" || !session.customerId) redirect("/login");

  const customerId = session.customerId;
  const params = await searchParams;

  // 1. Resolve Financial Years and Date Range
  const currentFy = fyOf(new Date()).code;
  const selectedFy = params?.fy && /^\d{4}-\d{2}$/.test(params.fy) ? params.fy : currentFy;

  let startDate: string;
  let endDate: string;
  if (params?.from && params?.to && isValidDate(params.from) && isValidDate(params.to)) {
    startDate = params.from;
    endDate = params.to;
  } else {
    const bounds = fyBounds(selectedFy);
    startDate = bounds.start;
    endDate = bounds.end;
  }

  // 2. Filters
  const typeFilter = params?.type === "income" || params?.type === "spend" ? params.type : "all";
  const taxFilter = (["personal", "business", "unsure"].includes(params?.tax ?? "") ? params.tax : "all") as TaxFlag | "all";
  const emergencyOnly = params?.emergency === "1";
  const openNotesOnly = params?.open_notes === "1";
  const showDeleted = params?.deleted === "1";
  const rawQuery = (params?.q ?? "").trim().slice(0, 100);
  const safeQ = rawQuery ? escapeLikeWildcards(rawQuery) : "";

  // 2.5 Lazy catch-up for due recurring bills before querying ledger entries
  await postDueRecurringBillsSafe(session.supabase);

  // 3. Initiate Settings & Categories in parallel with data queries
  const settingsPromise = session.supabase
    .from("settings")
    .select(SETTINGS_COLUMNS)
    .eq("customer_id", customerId)
    .maybeSingle();

  const catsPromise = session.supabase
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .eq("customer_id", customerId);

  // 4. Open notes target IDs (if open_notes filter active)
  const openNotesPromise = openNotesOnly
    ? session.supabase
        .from("ca_notes")
        .select("transaction_id, income_id")
        .eq("customer_id", customerId)
        .is("parent_note_id", null)
        .eq("status", "open")
        .is("deleted_at", null)
    : Promise.resolve({ data: null });

  // 5. Query Income (unless typeFilter is 'spend', category is selected, or emergencyOnly)
  const shouldFetchIncome =
    typeFilter !== "spend" && !params?.category && !emergencyOnly;

  const incomePromise: Promise<IncomeRow[]> = shouldFetchIncome
    ? (async () => {
      let openIncIds: string[] | null = null;
      if (openNotesOnly) {
        const { data: openNotes } = await openNotesPromise;
        const incSet = new Set<string>();
        for (const n of openNotes ?? []) {
          if (n.income_id) incSet.add(n.income_id);
        }
        openIncIds = Array.from(incSet);
        if (openIncIds.length === 0) return [];
      }

      let q = session.supabase
        .from("income")
        .select(INCOME_COLUMNS)
        .eq("customer_id", customerId)
        .gte("entry_date", startDate)
        .lte("entry_date", endDate);

      if (!showDeleted) q = q.is("deleted_at", null);
      if (taxFilter !== "all") q = q.eq("tax_flag", taxFilter);
      if (safeQ) {
        q = q.or(
          `source.ilike.%${safeQ}%,client.ilike.%${safeQ}%,invoice_number.ilike.%${safeQ}%,note.ilike.%${safeQ}%`,
        );
      }
      if (openIncIds && openIncIds.length > 0) {
        q = q.in("id", openIncIds);
      }

      const { data } = await q.order("entry_date", { ascending: false });
      return (data ?? []) as unknown as IncomeRow[];
    })()
    : Promise.resolve([]);

  // 6. Query Transactions (unless typeFilter is 'income')
  const shouldFetchSpend = typeFilter !== "income";

  const spendPromise: Promise<TransactionRow[]> = shouldFetchSpend
    ? (async () => {
      let openTxIds: string[] | null = null;
      if (openNotesOnly) {
        const { data: openNotes } = await openNotesPromise;
        const txSet = new Set<string>();
        for (const n of openNotes ?? []) {
          if (n.transaction_id) txSet.add(n.transaction_id);
        }
        openTxIds = Array.from(txSet);
        if (openTxIds.length === 0) return [];
      }

      let q = session.supabase
        .from("transactions")
        .select(TRANSACTION_COLUMNS)
        .eq("customer_id", customerId)
        .gte("entry_date", startDate)
        .lte("entry_date", endDate);

      if (!showDeleted) q = q.is("deleted_at", null);
      if (taxFilter !== "all") q = q.eq("tax_flag", taxFilter);
      if (emergencyOnly) q = q.eq("from_emergency", true);
      if (params?.category) {
        const catsRes = await catsPromise;
        const categories = (catsRes.data ?? []) as CategoryRow[];
        const catIds = getCategoryAndDescendantIds(params.category, categories);
        q = q.in("category_id", catIds);
      }
      if (safeQ) {
        q = q.or(`note.ilike.%${safeQ}%,payment_method.ilike.%${safeQ}%`);
      }
      if (openTxIds && openTxIds.length > 0) {
        q = q.in("id", openTxIds);
      }

      const { data } = await q.order("entry_date", { ascending: false });
      return (data ?? []) as unknown as TransactionRow[];
    })()
    : Promise.resolve([]);

  // Execute settings, categories, income, and transactions all in parallel
  const [settingsRes, catsRes, incomeRows, spendRows] = await Promise.all([
    settingsPromise,
    catsPromise,
    incomePromise,
    spendPromise,
  ]);

  const settings = (settingsRes.data as unknown as SettingsRow | null) ?? null;
  const categories = (catsRes.data ?? []) as CategoryRow[];
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const fys = listFys(settings?.tracking_start_month ?? null);

  // 7. Combine & Sort
  const combined: Omit<LedgerEntry, "open_notes_count" | "total_notes_count">[] = [];

  for (const i of incomeRows) {
    combined.push({
      kind: "income",
      id: i.id,
      customer_id: i.customer_id,
      entry_date: i.entry_date,
      amount_paise: i.amount_paise,
      tax_flag: i.tax_flag,
      deleted_at: i.deleted_at,
      note: i.note,
      updated_at: i.updated_at,
      source: i.source,
      client: i.client,
      invoice_number: i.invoice_number,
      tds_paise: i.tds_paise,
    });
  }

  for (const t of spendRows) {
    combined.push({
      kind: "spend",
      id: t.id,
      customer_id: t.customer_id,
      entry_date: t.entry_date,
      amount_paise: t.amount_paise,
      tax_flag: t.tax_flag,
      deleted_at: t.deleted_at,
      note: t.note,
      updated_at: t.updated_at,
      category_id: t.category_id,
      category_path: categoryPath(t.category_id, categoryMap),
      payment_method: t.payment_method,
      from_emergency: t.from_emergency,
    });
  }

  // Sort descending by date, then ID
  combined.sort((a, b) => {
    if (a.entry_date !== b.entry_date) {
      return b.entry_date.localeCompare(a.entry_date);
    }
    return b.id.localeCompare(a.id);
  });

  const totalCount = combined.length;
  const pageSize = 50;
  const pageParam = Math.max(1, Number(params?.page) || 1);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(pageParam, totalPages);

  const paged = combined.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // 8. Fetch Note and Attachment Counts for Current Page items
  const pageTxIds = paged.filter((p) => p.kind === "spend").map((p) => p.id);
  const pageIncIds = paged.filter((p) => p.kind === "income").map((p) => p.id);

  let openNotesMap = new Map<string, number>();
  let totalNotesMap = new Map<string, number>();
  let attachmentsMap = new Map<string, number>();
  let recurringLinks = new Map<string, { recurring_rule_id: string; recurring_due_date: string }>();

  if (pageTxIds.length > 0 || pageIncIds.length > 0) {
    let noteQuery = session.supabase
      .from("ca_notes")
      .select("id, transaction_id, income_id, status")
      .eq("customer_id", customerId)
      .is("parent_note_id", null)
      .is("deleted_at", null);

    let attQuery = session.supabase
      .from("attachments")
      .select("id, transaction_id, income_id")
      .eq("customer_id", customerId)
      .is("deleted_at", null);

    if (pageTxIds.length > 0 && pageIncIds.length > 0) {
      const filter = `transaction_id.in.(${pageTxIds.join(",")}),income_id.in.(${pageIncIds.join(",")})`;
      noteQuery = noteQuery.or(filter);
      attQuery = attQuery.or(filter);
    } else if (pageTxIds.length > 0) {
      noteQuery = noteQuery.in("transaction_id", pageTxIds);
      attQuery = attQuery.in("transaction_id", pageTxIds);
    } else {
      noteQuery = noteQuery.in("income_id", pageIncIds);
      attQuery = attQuery.in("income_id", pageIncIds);
    }

    const [{ data: pageNotes }, { data: pageAttachments }, links] = await Promise.all([
      noteQuery,
      attQuery,
      loadRecurringLinksForTxIds(session.supabase, customerId, pageTxIds),
    ]);
    recurringLinks = links;

    for (const n of pageNotes ?? []) {
      const targetId = n.transaction_id || n.income_id;
      if (targetId) {
        totalNotesMap.set(targetId, (totalNotesMap.get(targetId) ?? 0) + 1);
        if (n.status === "open") {
          openNotesMap.set(targetId, (openNotesMap.get(targetId) ?? 0) + 1);
        }
      }
    }

    for (const a of pageAttachments ?? []) {
      const targetId = a.transaction_id || a.income_id;
      if (targetId) {
        attachmentsMap.set(targetId, (attachmentsMap.get(targetId) ?? 0) + 1);
      }
    }
  }

  const entriesWithNotes: LedgerEntry[] = paged.map((e) => {
    const rec = e.kind === "spend" ? recurringLinks.get(e.id) : undefined;
    return {
      ...e,
      ...(rec ?? {}),
      open_notes_count: openNotesMap.get(e.id) ?? 0,
      total_notes_count: totalNotesMap.get(e.id) ?? 0,
      attachments_count: attachmentsMap.get(e.id) ?? 0,
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Ledger
        </h1>
        <p className="mt-0.5 text-sm text-muted">
          Financial vouchers for review, filtering, and audit remarks.
        </p>
      </div>

      <LedgerView
        entries={entriesWithNotes}
        totalCount={totalCount}
        currentPage={currentPage}
        pageSize={pageSize}
        categories={categories}
        fys={fys}
        currentUserId={session.user.id}
        role="customer"
        basePath="/ledger"
        incomeBasePath="/income"
        spendingBasePath="/transactions"
      />
    </div>
  );
}
