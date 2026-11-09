"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR, SIGNED_OUT, getSession, type ActionResult } from "@/lib/session";
import { CA_NOTE_COLUMNS, CATEGORY_COLUMNS, type CaNoteRow } from "@/lib/types";
import { isUuid, validateNoteBody } from "@/lib/validation";

const CONFLICT_MESSAGE =
  "This note was changed somewhere else (or deleted). Reload before trying again.";

function refresh() {
  revalidatePath("/", "layout");
}

function dbMessage(error: { code?: string; message?: string; details?: string }): string {
  console.error("db error (notes)", error.code, error.message);
  const text = `${error.message ?? ""} ${error.details ?? ""}`;
  if (text.includes("You cannot edit or hide the auditor's notes")) {
    return "You cannot edit or hide the auditor's notes (status changes only).";
  }
  if (text.includes("A note's author, owner, target and creation time can never be changed")) {
    return "A note's author, owner, target and creation time can never be changed.";
  }
  if (error.code === "42501") return "You do not have permission to do that.";
  return GENERIC_ERROR;
}

export interface NoteWithReplies extends CaNoteRow {
  replies: CaNoteRow[];
}

export async function createNote(input: {
  targetType: "transaction" | "income";
  targetId: string;
  body: string;
  parentNoteId?: string | null;
}): Promise<ActionResult<{ id: string }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;

  if (!isUuid(input.targetId)) return { ok: false, error: GENERIC_ERROR };
  if (input.parentNoteId && !isUuid(input.parentNoteId)) return { ok: false, error: GENERIC_ERROR };

  const v = validateNoteBody(input.body);
  if (!v.ok) return { ok: false, error: v.error };

  const isTx = input.targetType === "transaction";
  const targetTable = isTx ? "transactions" : "income";

  // Derive customer_id directly from the target voucher
  const { data: targetEntry, error: targetErr } = await session.supabase
    .from(targetTable)
    .select("customer_id")
    .eq("id", input.targetId)
    .maybeSingle();

  if (targetErr || !targetEntry) {
    return { ok: false, error: "The entry you are commenting on could not be found." };
  }

  const customerId = targetEntry.customer_id;

  const newRow = {
    customer_id: customerId,
    transaction_id: isTx ? input.targetId : null,
    income_id: isTx ? null : input.targetId,
    parent_note_id: input.parentNoteId ?? null,
    body: v.value,
    status: "open",
    author_id: session.user.id,
  };

  const { data, error } = await session.supabase
    .from("ca_notes")
    .insert(newRow)
    .select("id")
    .single();

  if (error || !data) return { ok: false, error: error ? dbMessage(error) : GENERIC_ERROR };
  refresh();
  return { ok: true, id: data.id as string };
}

export async function updateNoteBody(
  id: string,
  loadedUpdatedAt: string,
  body: string,
): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;
  if (!isUuid(id) || typeof loadedUpdatedAt !== "string") return { ok: false, error: GENERIC_ERROR };

  const v = validateNoteBody(body);
  if (!v.ok) return { ok: false, error: v.error };

  // Only the original author is permitted to update the note text
  const { data, error } = await session.supabase
    .from("ca_notes")
    .update({ body: v.value })
    .eq("id", id)
    .eq("author_id", session.user.id)
    .eq("updated_at", loadedUpdatedAt)
    .is("deleted_at", null)
    .select("id");

  if (error) return { ok: false, error: dbMessage(error) };
  if (!data || data.length === 0) return { ok: false, error: CONFLICT_MESSAGE, conflict: true };
  refresh();
  return { ok: true };
}

export async function setNoteStatus(
  id: string,
  loadedUpdatedAt: string,
  status: "open" | "resolved",
): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;
  if (!isUuid(id) || typeof loadedUpdatedAt !== "string") return { ok: false, error: GENERIC_ERROR };
  if (status !== "open" && status !== "resolved") return { ok: false, error: "Invalid status." };

  let query = session.supabase
    .from("ca_notes")
    .update({ status })
    .eq("id", id)
    .is("parent_note_id", null) // only top-level notes have status
    .eq("updated_at", loadedUpdatedAt)
    .is("deleted_at", null);

  // If auditor, enforce updating only her own note. If customer, enforce updating only notes on own ledger.
  if (session.role === "auditor") {
    query = query.eq("author_id", session.user.id);
  } else if (session.role === "customer" && session.customerId) {
    query = query.eq("customer_id", session.customerId);
  }

  const { data, error } = await query.select("id");
  if (error) return { ok: false, error: dbMessage(error) };
  if (!data || data.length === 0) return { ok: false, error: CONFLICT_MESSAGE, conflict: true };
  refresh();
  return { ok: true };
}

export async function deleteNote(
  id: string,
  loadedUpdatedAt: string,
): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;
  if (!isUuid(id) || typeof loadedUpdatedAt !== "string") return { ok: false, error: GENERIC_ERROR };

  // Only the author can soft-delete their own note. Customer cannot delete auditor notes.
  const { data, error } = await session.supabase
    .from("ca_notes")
    .update({
      deleted_at: new Date().toISOString(),
      deleted_by: session.user.id,
    })
    .eq("id", id)
    .eq("author_id", session.user.id)
    .eq("updated_at", loadedUpdatedAt)
    .is("deleted_at", null)
    .select("id");

  if (error) return { ok: false, error: dbMessage(error) };
  if (!data || data.length === 0) return { ok: false, error: CONFLICT_MESSAGE, conflict: true };
  refresh();
  return { ok: true };
}

export async function getNotesForEntry(
  targetType: "transaction" | "income",
  targetId: string,
  targetCustomerId?: string,
): Promise<ActionResult<{ notes: NoteWithReplies[] }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;
  if (!isUuid(targetId)) return { ok: false, error: GENERIC_ERROR };

  const isTx = targetType === "transaction";
  const targetTable = isTx ? "transactions" : "income";

  // 1. Verify the entry belongs to the caller (customer) or to the active shared customer (auditor)
  let entryQuery = session.supabase
    .from(targetTable)
    .select("customer_id")
    .eq("id", targetId);

  if (session.role === "customer") {
    if (!session.customerId) return { ok: false, error: "Customer not identified." };
    entryQuery = entryQuery.eq("customer_id", session.customerId);
  } else if (session.role === "auditor") {
    if (targetCustomerId) {
      if (!isUuid(targetCustomerId)) return { ok: false, error: "Invalid customer ID." };
      entryQuery = entryQuery.eq("customer_id", targetCustomerId);
    }
  } else {
    return { ok: false, error: GENERIC_ERROR };
  }

  const { data: targetEntry, error: targetErr } = await entryQuery.maybeSingle();
  if (targetErr || !targetEntry) {
    return { ok: false, error: "The entry could not be found." };
  }

  const customerId = targetEntry.customer_id;

  // 2. Filter ca_notes by customer_id as well
  const { data, error } = await session.supabase
    .from("ca_notes")
    .select(CA_NOTE_COLUMNS)
    .eq("customer_id", customerId)
    .eq(isTx ? "transaction_id" : "income_id", targetId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  if (error) return { ok: false, error: dbMessage(error) };

  const rows = (data ?? []) as unknown as CaNoteRow[];
  const topLevel: NoteWithReplies[] = [];
  const repliesByParent = new Map<string, CaNoteRow[]>();

  for (const row of rows) {
    if (row.parent_note_id) {
      const list = repliesByParent.get(row.parent_note_id) ?? [];
      list.push(row);
      repliesByParent.set(row.parent_note_id, list);
    } else {
      topLevel.push({ ...row, replies: [] });
    }
  }

  for (const note of topLevel) {
    note.replies = repliesByParent.get(note.id) ?? [];
  }

  return { ok: true, notes: topLevel };
}

export async function getOpenNotesCount(
  targetCustomerId?: string,
): Promise<ActionResult<{ count: number }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;

  let query = session.supabase
    .from("ca_notes")
    .select("id", { count: "exact", head: true })
    .is("parent_note_id", null)
    .eq("status", "open")
    .is("deleted_at", null);

  if (session.role === "customer" && session.customerId) {
    query = query.eq("customer_id", session.customerId);
  } else if (session.role === "auditor" && targetCustomerId && isUuid(targetCustomerId)) {
    query = query.eq("customer_id", targetCustomerId);
  }

  const { count, error } = await query;
  if (error) {
    console.error("open notes count error", error.message);
    return { ok: true, count: 0 };
  }
  return { ok: true, count: count ?? 0 };
}

export interface InboxNoteItem {
  id: string;
  customer_id: string;
  transaction_id: string | null;
  income_id: string | null;
  body: string;
  status: "open" | "resolved";
  author_id: string;
  created_at: string;
  updated_at: string;
  replies_count: number;
  target_summary: {
    kind: "income" | "spend";
    id: string;
    date: string;
    amount_paise: number;
    title: string;
    details: string | null;
  } | null;
}

export async function getInboxNotes(
  statusFilter: "open" | "resolved" | "all" = "open",
  targetCustomerId?: string,
): Promise<ActionResult<{ items: InboxNoteItem[] }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;

  let customerId: string | null = null;
  if (session.role === "customer") {
    customerId = session.customerId;
  } else if (session.role === "auditor" && targetCustomerId && isUuid(targetCustomerId)) {
    customerId = targetCustomerId;
  }

  let query = session.supabase
    .from("ca_notes")
    .select(CA_NOTE_COLUMNS)
    .is("parent_note_id", null)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (customerId) {
    query = query.eq("customer_id", customerId);
  }

  if (statusFilter === "open") query = query.eq("status", "open");
  if (statusFilter === "resolved") query = query.eq("status", "resolved");

  const { data, error } = await query;
  if (error) return { ok: false, error: dbMessage(error) };

  const notes = (data ?? []) as unknown as CaNoteRow[];
  if (notes.length === 0) return { ok: true, items: [] };

  const noteIds = notes.map((n) => n.id);
  const txIds = notes.map((n) => n.transaction_id).filter((id): id is string => Boolean(id));
  const incIds = notes.map((n) => n.income_id).filter((id): id is string => Boolean(id));

  let catQuery = session.supabase
    .from("categories")
    .select(CATEGORY_COLUMNS);
  if (customerId) catQuery = catQuery.eq("customer_id", customerId);

  const [repliesRes, txRes, incRes, catsRes] = await Promise.all([
    session.supabase
      .from("ca_notes")
      .select("parent_note_id")
      .in("parent_note_id", noteIds)
      .is("deleted_at", null),
    txIds.length > 0
      ? session.supabase
          .from("transactions")
          .select("id, entry_date, amount_paise, category_id, note")
          .in("id", txIds)
      : Promise.resolve({ data: [] }),
    incIds.length > 0
      ? session.supabase
          .from("income")
          .select("id, entry_date, amount_paise, source, client, note")
          .in("id", incIds)
      : Promise.resolve({ data: [] }),
    catQuery,
  ]);

  const replyCounts = new Map<string, number>();
  for (const r of repliesRes.data ?? []) {
    if (r.parent_note_id) {
      replyCounts.set(r.parent_note_id, (replyCounts.get(r.parent_note_id) ?? 0) + 1);
    }
  }

  const categoryMap = new Map((catsRes.data ?? []).map((c) => [c.id, c]));
  const txMap = new Map((txRes.data ?? []).map((t) => [t.id, t]));
  const incMap = new Map((incRes.data ?? []).map((i) => [i.id, i]));

  const { categoryPath } = await import("@/lib/categories");

  const items: InboxNoteItem[] = notes.map((n) => {
    let summary: InboxNoteItem["target_summary"] = null;
    if (n.transaction_id && txMap.has(n.transaction_id)) {
      const t = txMap.get(n.transaction_id)!;
      summary = {
        kind: "spend",
        id: t.id,
        date: t.entry_date,
        amount_paise: t.amount_paise,
        title: categoryPath(t.category_id, categoryMap),
        details: t.note,
      };
    } else if (n.income_id && incMap.has(n.income_id)) {
      const i = incMap.get(n.income_id)!;
      summary = {
        kind: "income",
        id: i.id,
        date: i.entry_date,
        amount_paise: i.amount_paise,
        title: i.source,
        details: [i.client, i.note].filter(Boolean).join(" · ") || null,
      };
    }

    return {
      id: n.id,
      customer_id: n.customer_id,
      transaction_id: n.transaction_id,
      income_id: n.income_id,
      body: n.body,
      status: n.status,
      author_id: n.author_id,
      created_at: n.created_at,
      updated_at: n.updated_at,
      replies_count: replyCounts.get(n.id) ?? 0,
      target_summary: summary,
    };
  });

  return { ok: true, items };
}
