"use client";

import { useEffect, useState, useTransition } from "react";
import {
  deleteAttachment,
  getAttachmentSignedUrl,
  getAttachmentsForEntry,
  uploadAttachment,
} from "@/app/actions/attachments";
import {
  ATTACHMENT_ERRORS,
  MAX_ATTACHMENT_SIZE_BYTES,
  formatAttachmentSize,
  validateAttachmentMagicBytes,
} from "@/lib/attachments";
import { formatDateTimeIST } from "@/lib/dates";
import type { AttachmentRow } from "@/lib/types";

interface Props {
  targetType: "income" | "transaction";
  targetId: string;
  customerId: string;
  canUpload: boolean;
  canDelete: boolean;
  onCountChange?: (count: number) => void;
}

export function EntryAttachments({
  targetType,
  targetId,
  customerId,
  canUpload,
  canDelete,
  onCountChange,
}: Props) {
  const [attachments, setAttachments] = useState<AttachmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [uploading, startUpload] = useTransition();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAttachmentsForEntry(targetType, targetId, customerId).then((res) => {
      if (!cancelled) {
        setLoading(false);
        if (res.ok) {
          setAttachments(res.attachments);
          onCountChange?.(res.attachments.length);
        } else {
          setError(res.error);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [targetType, targetId, customerId, onCountChange]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
      setError(ATTACHMENT_ERRORS.TOO_LARGE);
      e.target.value = "";
      return;
    }

    try {
      const slice = file.slice(0, 32);
      const buf = await slice.arrayBuffer();
      const val = validateAttachmentMagicBytes(buf);
      if (!val.ok) {
        setError(val.error);
        e.target.value = "";
        return;
      }
    } catch {
      // Fallback to server validation if slice reading fails
    }

    setSelectedFile(file);
  }

  function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) return;
    setError(null);

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("targetType", targetType);
    formData.append("targetId", targetId);

    startUpload(async () => {
      const res = await uploadAttachment(formData);
      if (res.ok) {
        const next = [res.attachment, ...attachments];
        setAttachments(next);
        setSelectedFile(null);
        onCountChange?.(next.length);
        const fileInput = document.getElementById("receipt-file-input") as HTMLInputElement;
        if (fileInput) fileInput.value = "";
      } else {
        setError(res.error);
      }
    });
  }

  async function handleView(attachment: AttachmentRow) {
    setError(null);
    setOpeningId(attachment.id);
    try {
      const res = await getAttachmentSignedUrl(attachment.id, customerId);
      if (res.ok && res.signedUrl) {
        window.open(res.signedUrl, "_blank", "noopener,noreferrer");
      } else {
        setError(res.ok ? "Could not open link." : res.error);
      }
    } finally {
      setOpeningId(null);
    }
  }

  async function handleDelete(attachmentId: string) {
    if (!confirm("Are you sure you want to permanently delete this receipt file?")) {
      return;
    }
    setError(null);
    setDeletingId(attachmentId);
    try {
      const res = await deleteAttachment(attachmentId);
      if (res.ok) {
        const next = attachments.filter((a) => a.id !== attachmentId);
        setAttachments(next);
        onCountChange?.(next.length);
      } else {
        setError(res.error);
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
          <span>📎</span> Receipts & Bills
          {attachments.length > 0 && (
            <span className="rounded-full bg-surface-raised px-2 py-0.5 text-xs text-foreground-muted">
              {attachments.length}
            </span>
          )}
        </h3>
      </div>

      {loading ? (
        <p className="text-xs text-foreground-muted">Loading receipts…</p>
      ) : attachments.length === 0 ? (
        <p className="text-xs text-foreground-muted italic">No receipts attached to this entry.</p>
      ) : (
        <ul className="space-y-2">
          {attachments.map((att) => (
            <li
              key={att.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-raised/50 p-2.5 text-xs"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">{att.file_name}</p>
                <p className="text-[11px] text-foreground-muted">
                  {formatAttachmentSize(att.file_size_bytes)} · {formatDateTimeIST(att.created_at)}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleView(att)}
                  disabled={openingId === att.id}
                  className="rounded border border-surface-border bg-surface px-2.5 py-1 text-xs font-semibold text-blue-400 hover:text-blue-300 disabled:opacity-60"
                >
                  {openingId === att.id ? "Opening…" : "View / Download"}
                </button>

                {canDelete && (
                  <button
                    type="button"
                    onClick={() => handleDelete(att.id)}
                    disabled={deletingId === att.id}
                    className="rounded border border-surface-border bg-surface px-2.5 py-1 text-xs font-semibold text-red-400 hover:text-red-300 disabled:opacity-60"
                  >
                    {deletingId === att.id ? "Deleting…" : "Delete"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {canUpload && (
        <form onSubmit={handleUpload} className="mt-3 space-y-2 border-t border-surface-border/60 pt-3">
          <div className="space-y-1">
            <label htmlFor="receipt-file-input" className="block text-xs font-medium text-foreground">
              Attach a receipt or bill (JPEG, PNG, WebP, PDF up to 10MB)
            </label>
            <input
              id="receipt-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={handleFileSelect}
              disabled={uploading}
              className="block w-full text-xs text-foreground-muted file:mr-3 file:min-h-9 file:rounded-lg file:border-0 file:bg-surface-raised file:px-3 file:py-1 file:text-xs file:font-semibold file:text-foreground hover:file:bg-surface-border cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between pt-1">
            <p className="text-[11px] text-foreground-muted">
              🔒 Receipts are private and visible only to you and, if sharing is on, the CA.
            </p>

            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="min-h-9 rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"
            >
              {uploading ? "Uploading receipt…" : "Upload receipt"}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-alert-red/60 bg-red-950/40 px-3 py-2 text-xs text-red-200">
          <span aria-hidden="true">⚠ </span>
          {error}
        </p>
      )}
    </div>
  );
}
