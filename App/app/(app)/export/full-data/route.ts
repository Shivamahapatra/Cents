import { NextRequest, NextResponse } from "next/server";
import { DEMO_RESTRICTED_ERROR } from "@/lib/demo";
import { getSession } from "@/lib/session";
import { decideExportDeliveryOnLogFailure, sanitizeFileName } from "@/lib/exportUtils";
import { filterVisibleGoals } from "@/lib/goals";
import {
  CATEGORY_COLUMNS,
  CUSTOMER_COLUMNS,
  GOAL_COLUMNS,
  INCOME_COLUMNS,
  SETTINGS_COLUMNS,
  TRANSACTION_COLUMNS,
  CA_NOTE_COLUMNS,
  EXPORT_LOG_COLUMNS,
  ATTACHMENT_COLUMNS,
  type CustomerRow,
  type AttachmentRow,
  type GoalRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  if (session.role !== "customer" || !session.customerId) {
    return new NextResponse("Forbidden: Full data download is for customers only.", {
      status: 403,
    });
  }
  if (session.isDemo) {
    return new NextResponse(DEMO_RESTRICTED_ERROR, { status: 403 });
  }

  const customerId = session.customerId;

  // 1. Fetch complete data across all tables including soft-deleted rows
  const [
    custRes,
    settingsRes,
    catsRes,
    goalsRes,
    incomeRes,
    txRes,
    notesRes,
    changesRes,
    exportsRes,
    attachmentsRes,
  ] = await Promise.all([
    session.supabase
      .from("customers")
      .select(CUSTOMER_COLUMNS)
      .eq("id", customerId)
      .maybeSingle(),
    session.supabase
      .from("settings")
      .select(SETTINGS_COLUMNS)
      .eq("customer_id", customerId)
      .maybeSingle(),
    session.supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .eq("customer_id", customerId)
      .order("sort_order", { ascending: true }),
    session.supabase
      .from("goals")
      .select(GOAL_COLUMNS)
      .eq("customer_id", customerId)
      .order("month", { ascending: false }),
    session.supabase
      .from("income")
      .select(INCOME_COLUMNS)
      .eq("customer_id", customerId)
      .order("entry_date", { ascending: false }),
    session.supabase
      .from("transactions")
      .select(TRANSACTION_COLUMNS)
      .eq("customer_id", customerId)
      .order("entry_date", { ascending: false }),
    session.supabase
      .from("ca_notes")
      .select(CA_NOTE_COLUMNS)
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false }),
    session.supabase
      .from("change_log")
      .select("id, customer_id, table_name, record_id, action, changed_by, old_data, new_data, created_at")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false }),
    session.supabase
      .from("export_log")
      .select(EXPORT_LOG_COLUMNS)
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false }),
    session.supabase
      .from("attachments")
      .select(ATTACHMENT_COLUMNS)
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false }),
  ]);

  const customer = custRes.data as unknown as CustomerRow | null;
  const settings = settingsRes.data;
  const categories = catsRes.data ?? [];
  // Centralised tombstone suppression: limit_paise = 0 rows are internal carry-forward stops and must never appear as goals.
  const visibleGoals = filterVisibleGoals((goalsRes.data ?? []) as GoalRow[]);
  const income = incomeRes.data ?? [];
  const transactions = txRes.data ?? [];
  const notes = notesRes.data ?? [];
  const changes = changesRes.data ?? [];
  const exportLogs = exportsRes.data ?? [];
  const attachments = (attachmentsRes.data ?? []) as unknown as AttachmentRow[];

  // Generate temporary download URLs (valid for 1 hour) for active attachments
  const attachmentsWithUrls = await Promise.all(
    attachments.map(async (att) => {
      if (att.deleted_at) {
        return { ...att, download_url: null };
      }
      try {
        const { data: signData } = await session.supabase.storage
          .from("receipts")
          .createSignedUrl(att.storage_path, 3600);
        return { ...att, download_url: signData?.signedUrl ?? null };
      } catch {
        return { ...att, download_url: null };
      }
    }),
  );

  const counts = {
    customer: customer ? 1 : 0,
    settings: settings ? 1 : 0,
    buckets: categories.length,
    goals: visibleGoals.length,
    income: income.length,
    spending: transactions.length,
    notes: notes.length,
    change_log: changes.length,
    export_log: exportLogs.length,
    attachments: attachments.length,
  };

  // 2. Log export via RPC
  const { error: logErr } = await session.supabase.rpc("log_export", {
    p_customer: customerId,
    p_kind: "full_data",
    p_from: null,
    p_to: null,
    p_counts: counts,
  });

  let logWarningHeader: string | null = null;
  if (logErr) {
    console.error("log_export rpc error (full_data)", logErr.message);
    const decision = decideExportDeliveryOnLogFailure("customer");
    if (!decision.deliverFile) {
      return new NextResponse(decision.errorMessage ?? "Export failed to log.", {
        status: decision.httpStatus ?? 500,
      });
    }
    logWarningHeader = decision.warningHeader;
  }

  // 3. Assemble JSON export package
  const exportPayload = {
    metadata: {
      application: "Cents",
      export_kind: "full_customer_data_dump",
      generated_at: new Date().toISOString(),
      customer_id: customerId,
      customer_name: customer?.display_name ?? "Customer",
      notice:
        "Complete copy of your Cents records as of this timestamp, including active and soft-deleted rows.",
      counts,
    },
    customer,
    settings,
    buckets: categories,
    goals: visibleGoals,
    income,
    spending: transactions,
    ca_notes: notes,
    change_log: changes,
    export_log: exportLogs,
    attachments: attachmentsWithUrls,
  };

  const jsonString = JSON.stringify(exportPayload, null, 2);
  const nowStr = new Date().toISOString().slice(0, 10);
  const sanitizedName = sanitizeFileName(customer?.display_name || "Customer");
  const filename = `Cents_${sanitizedName}_full_data_${nowStr}.json`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
  };

  if (logWarningHeader) {
    headers["X-Cents-Export-Warning"] = logWarningHeader;
  }

  return new NextResponse(jsonString, {
    status: 200,
    headers,
  });
}

