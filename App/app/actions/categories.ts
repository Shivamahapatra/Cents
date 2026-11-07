"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR, getSession, requireCustomer, type ActionResult } from "@/lib/session";
import { CATEGORY_COLUMNS, type CategoryRow } from "@/lib/types";
import { MAX_DEPTH, canAddChild, isDefaultBucket } from "@/lib/categories";
import { isUuid, validateCategoryName } from "@/lib/validation";

const DUPLICATE_MESSAGE = "A bucket with that name already exists here. Choose a different name.";

function refresh() {
  revalidatePath("/", "layout");
}

function dbMessage(error: { code?: string; message?: string }): string {
  console.error("db error", error.code, error.message);
  if (error.code === "23505") return DUPLICATE_MESSAGE;
  if (error.code === "42501") return "You do not have permission to do that.";
  return GENERIC_ERROR;
}

async function loadActive(
  supabase: NonNullable<Awaited<ReturnType<typeof getSession>>>["supabase"],
  customerId: string,
) {
  const { data } = await supabase
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .eq("customer_id", customerId)
    .is("deleted_at", null);
  return (data ?? []) as CategoryRow[];
}

/**
 * Adds a bucket. With parentId it becomes a sub-bucket and inherits the parent's kind.
 * Without parentId it is a top-level bucket: kind 'investments' (one-tap option) or 'custom'.
 */
export async function addCategory(
  parentId: string | null,
  name: string,
  topLevelKind: "custom" | "investments" = "custom",
): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  const n = validateCategoryName(name);
  if (!n.ok) return { ok: false, error: n.error };
  if (parentId !== null && !isUuid(parentId)) return { ok: false, error: GENERIC_ERROR };

  const { supabase, user, customerId } = auth.session;
  const active = await loadActive(supabase, customerId);
  const byId = new Map(active.map((c) => [c.id, c]));

  let kind: CategoryRow["kind"];
  if (parentId) {
    const parent = byId.get(parentId);
    if (!parent) return { ok: false, error: "That parent bucket no longer exists." };
    if (!canAddChild(parentId, byId)) {
      return { ok: false, error: `Buckets can be nested at most ${MAX_DEPTH} levels deep.` };
    }
    kind = parent.kind;
  } else {
    kind = topLevelKind === "investments" ? "investments" : "custom";
  }

  const siblings = active.filter((c) => c.parent_id === parentId);
  const sortOrder = siblings.reduce((max, c) => Math.max(max, c.sort_order), 0) + 1;

  const { error } = await supabase
    .from("categories")
    .insert({
      customer_id: customerId,
      parent_id: parentId,
      name: n.value,
      kind,
      sort_order: sortOrder,
      created_by: user.id,
    });
  if (error) return { ok: false, error: dbMessage(error) };
  refresh();
  return { ok: true };
}

export async function renameCategory(id: string, name: string): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  const n = validateCategoryName(name);
  if (!n.ok) return { ok: false, error: n.error };
  if (!isUuid(id)) return { ok: false, error: GENERIC_ERROR };

  const { data, error } = await auth.session.supabase
    .from("categories")
    .update({ name: n.value })
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .is("deleted_at", null)
    .select("id");
  if (error) return { ok: false, error: dbMessage(error) };
  if (!data || data.length === 0) return { ok: false, error: "That bucket no longer exists." };
  refresh();
  return { ok: true };
}

/** Moves a bucket up or down among its siblings by renumbering sort_order 1..n. */
export async function moveCategory(id: string, direction: "up" | "down"): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (!isUuid(id) || (direction !== "up" && direction !== "down")) return { ok: false, error: GENERIC_ERROR };

  const { supabase, customerId } = auth.session;
  const active = await loadActive(supabase, customerId);
  const target = active.find((c) => c.id === id);
  if (!target) return { ok: false, error: "That bucket no longer exists." };

  const siblings = active
    .filter((c) => c.parent_id === target.parent_id)
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const index = siblings.findIndex((c) => c.id === id);
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= siblings.length) return { ok: true };

  [siblings[index], siblings[swapWith]] = [siblings[swapWith], siblings[index]];
  for (let i = 0; i < siblings.length; i++) {
    if (siblings[i].sort_order === i + 1) continue;
    const { error } = await supabase
      .from("categories")
      .update({ sort_order: i + 1 })
      .eq("id", siblings[i].id)
      .eq("customer_id", customerId)
      .is("deleted_at", null);
    if (error) return { ok: false, error: dbMessage(error) };
  }
  refresh();
  return { ok: true };
}

/** Archive = soft delete. Old transactions keep showing the category name. */
export async function archiveCategory(id: string): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (!isUuid(id)) return { ok: false, error: GENERIC_ERROR };

  const { supabase, user, customerId } = auth.session;
  const active = await loadActive(supabase, customerId);
  const target = active.find((c) => c.id === id);
  if (!target) return { ok: false, error: "That bucket no longer exists." };
  if (isDefaultBucket(target)) {
    return { ok: false, error: `${target.name} is a default bucket and cannot be archived.` };
  }
  if (active.some((c) => c.parent_id === id)) {
    return { ok: false, error: "Archive its sub-buckets first." };
  }

  const { error } = await supabase
    .from("categories")
    .update({ deleted_at: new Date().toISOString(), deleted_by: user.id })
    .eq("id", id)
    .eq("customer_id", customerId)
    .is("deleted_at", null);
  if (error) return { ok: false, error: dbMessage(error) };
  refresh();
  return { ok: true };
}
