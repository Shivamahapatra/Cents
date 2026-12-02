"use server";

import { revalidatePath } from "next/cache";
import { DEMO_RESTRICTED_ERROR } from "@/lib/demo";
import {
  GENERIC_ERROR,
  SIGNED_OUT,
  requireCustomer,
  getSession,
  type ActionResult,
} from "@/lib/session";
import {
  ATTACHMENT_COLUMNS,
  type AttachmentRow,
} from "@/lib/types";
import { isUuid } from "@/lib/validation";
import {
  ATTACHMENT_ERRORS,
  MAX_ATTACHMENT_SIZE_BYTES,
  generateAttachmentStoragePath,
  sanitizeAttachmentFileName,
  validateAttachmentMagicBytes,
} from "@/lib/attachments";

function refresh() {
  revalidatePath("/", "layout");
}

/**
 * Uploads a receipt or bill attachment to the private 'receipts' bucket and inserts
 * metadata into public.attachments. Scoped strictly to the authenticated customer.
 */
export async function uploadAttachment(
  formData: FormData,
): Promise<ActionResult<{ attachment: AttachmentRow }>> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (auth.session.isDemo) return { ok: false, error: DEMO_RESTRICTED_ERROR };

  const file = formData.get("file") as File | null;
  const targetType = formData.get("targetType") as string | null;
  const targetId = formData.get("targetId") as string | null;

  if (!file) {
    return { ok: false, error: ATTACHMENT_ERRORS.NO_FILE };
  }
  if (
    (targetType !== "income" && targetType !== "transaction") ||
    !targetId ||
    !isUuid(targetId)
  ) {
    return { ok: false, error: GENERIC_ERROR };
  }

  // 1. Enforce size limit (10MB)
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return { ok: false, error: ATTACHMENT_ERRORS.TOO_LARGE };
  }
  if (file.size === 0) {
    return { ok: false, error: ATTACHMENT_ERRORS.EMPTY_FILE };
  }

  // 2. Validate magic bytes by actual content
  const arrayBuffer = await file.arrayBuffer();
  const validation = validateAttachmentMagicBytes(arrayBuffer);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  // 3. Confirm target entry exists and belongs to this customer
  const table = targetType === "income" ? "income" : "transactions";
  const { data: targetEntry, error: targetErr } = await auth.session.supabase
    .from(table)
    .select("id")
    .eq("id", targetId)
    .eq("customer_id", auth.session.customerId)
    .is("deleted_at", null)
    .maybeSingle();

  if (targetErr || !targetEntry) {
    return { ok: false, error: "The associated voucher does not exist or has been deleted." };
  }

  // 4. Sanitize file name and construct storage path
  const cleanName = sanitizeAttachmentFileName(file.name, validation.extension);
  const storagePath = generateAttachmentStoragePath(
    auth.session.customerId,
    targetType,
    targetId,
    cleanName,
  );

  // 5. Upload to private Supabase Storage
  const { error: uploadErr } = await auth.session.supabase.storage
    .from("receipts")
    .upload(storagePath, arrayBuffer, {
      contentType: validation.mimeType,
      upsert: false,
    });

  if (uploadErr) {
    console.error("Storage upload error", uploadErr.message);
    return { ok: false, error: "Failed to upload file to storage. Please try again." };
  }

  // 6. Record metadata in public.attachments
  const { data: attachmentData, error: dbErr } = await auth.session.supabase
    .from("attachments")
    .insert({
      customer_id: auth.session.customerId,
      transaction_id: targetType === "transaction" ? targetId : null,
      income_id: targetType === "income" ? targetId : null,
      storage_path: storagePath,
      file_name: cleanName,
      file_size_bytes: file.size,
      mime_type: validation.mimeType,
      created_by: auth.session.user.id,
    })
    .select(ATTACHMENT_COLUMNS)
    .single();

  if (dbErr || !attachmentData) {
    console.error("Attachment record error", dbErr?.message);
    // Rollback storage file on DB error to avoid orphaned storage objects
    await auth.session.supabase.storage.from("receipts").remove([storagePath]);
    return { ok: false, error: "Failed to save attachment metadata." };
  }

  refresh();
  return { ok: true, attachment: attachmentData as unknown as AttachmentRow };
}

/**
 * Returns a short-lived signed URL (~60 second expiry) for previewing or downloading
 * a receipt. Scoped to the owning customer or the auditor (if shared).
 */
export async function getAttachmentSignedUrl(
  attachmentId: string,
  targetCustomerId?: string,
): Promise<ActionResult<{ signedUrl: string; fileName: string; mimeType: string | null }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;
  if (!isUuid(attachmentId)) return { ok: false, error: GENERIC_ERROR };

  let customerId: string | null = null;
  if (session.role === "customer") {
    customerId = session.customerId;
  } else if (session.role === "auditor" && targetCustomerId && isUuid(targetCustomerId)) {
    customerId = targetCustomerId;
  }

  if (!customerId) return { ok: false, error: "Customer not identified." };

  const { data: attachment, error: dbErr } = await session.supabase
    .from("attachments")
    .select(ATTACHMENT_COLUMNS)
    .eq("id", attachmentId)
    .eq("customer_id", customerId)
    .is("deleted_at", null)
    .maybeSingle();

  if (dbErr || !attachment) {
    return { ok: false, error: "Attachment not found or access denied." };
  }

  // Create signed URL valid for 60 seconds
  const { data: signData, error: signErr } = await session.supabase.storage
    .from("receipts")
    .createSignedUrl(attachment.storage_path, 60);

  if (signErr || !signData?.signedUrl) {
    console.error("Signed URL creation error", signErr?.message);
    return { ok: false, error: "Could not generate download link. Please try again." };
  }

  return {
    ok: true,
    signedUrl: signData.signedUrl,
    fileName: attachment.file_name,
    mimeType: attachment.mime_type,
  };
}

/**
 * Soft-deletes an attachment row and purges the file from private Supabase Storage.
 * Only the customer who owns the attachment can delete it.
 */
export async function deleteAttachment(attachmentId: string): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (auth.session.isDemo) return { ok: false, error: DEMO_RESTRICTED_ERROR };
  if (!isUuid(attachmentId)) return { ok: false, error: GENERIC_ERROR };

  const { data: attachment, error: fetchErr } = await auth.session.supabase
    .from("attachments")
    .select("id, storage_path")
    .eq("id", attachmentId)
    .eq("customer_id", auth.session.customerId)
    .is("deleted_at", null)
    .maybeSingle();

  if (fetchErr || !attachment) {
    return { ok: false, error: "Attachment not found." };
  }

  // 1. Soft-delete attachment row in database
  const { error: dbErr } = await auth.session.supabase
    .from("attachments")
    .update({
      deleted_at: new Date().toISOString(),
      deleted_by: auth.session.user.id,
    })
    .eq("id", attachmentId)
    .eq("customer_id", auth.session.customerId);

  if (dbErr) {
    console.error("Attachment soft-delete error", dbErr.message);
    return { ok: false, error: "Could not remove attachment." };
  }

  // 2. Delete file from Supabase Storage
  const { error: storageErr } = await auth.session.supabase.storage
    .from("receipts")
    .remove([attachment.storage_path]);

  if (storageErr) {
    console.error("Storage object removal error", storageErr.message);
  }

  refresh();
  return { ok: true };
}

/**
 * Lists active attachments for a given voucher/entry.
 */
export async function getAttachmentsForEntry(
  targetType: "income" | "transaction",
  targetId: string,
  targetCustomerId?: string,
): Promise<ActionResult<{ attachments: AttachmentRow[] }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;
  if (
    !isUuid(targetId) ||
    (targetType !== "income" && targetType !== "transaction")
  ) {
    return { ok: false, error: GENERIC_ERROR };
  }

  let customerId: string | null = null;
  if (session.role === "customer") {
    customerId = session.customerId;
  } else if (session.role === "auditor" && targetCustomerId && isUuid(targetCustomerId)) {
    customerId = targetCustomerId;
  }

  if (!customerId) return { ok: false, error: "Customer not identified." };

  let query = session.supabase
    .from("attachments")
    .select(ATTACHMENT_COLUMNS)
    .eq("customer_id", customerId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (targetType === "income") {
    query = query.eq("income_id", targetId);
  } else {
    query = query.eq("transaction_id", targetId);
  }

  const { data, error } = await query;
  if (error) {
    console.error("getAttachmentsForEntry error", error.message);
    return { ok: false, error: "Could not load attachments." };
  }

  return { ok: true, attachments: (data ?? []) as unknown as AttachmentRow[] };
}
