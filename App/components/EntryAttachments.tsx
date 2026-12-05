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
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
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
    setError(null);
    setDeletingId(attachmentId);
    try {
      const res = await deleteAttachment(attachmentId);
      if (res.ok) {
        const next = attachments.filter((a) => a.id !== attachmentId);
        setAttachments(next);
        setConfirmDeleteId(null);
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
          <svg className="w-4 h-4 text-muted shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
          </svg>
          <span>Receipts &amp; bills</span>
          {attachments.length > 0 && (
            <span className="bh-badge tabular-nums">
              {attachments.length}
            </span>
          )}
        </h3>
      </div>

      {loading ? (
        <p className="text-xs text-muted">Loading receipts…</p>
      ) : attachments.length === 0 ? (
        <p className="text-xs text-muted">No receipts attached to this entry.</p>
      ) : (
        <ul className="divide-y divide-hairline border-y border-hairline">
          {attachments.map((att) => {
            const isConfirming = confirmDeleteId === att.id;
            return (
              <li
                key={att.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">{att.file_name}</p>
                  <p className="text-[11px] text-muted font-sans tabular-nums">
                    {formatAttachmentSize(att.file_size_bytes)} · {formatDateTimeIST(att.created_at)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleView(att)}
                    disabled={openingId === att.id}
                    className="min-h-11 lg:min-h-9 px-2.5 rounded border border-hairline bg-surface hover:bg-surface-hover text-xs font-semibold text-accent disabled:opacity-60 cursor-pointer"
                  >
                    {openingId === att.id ? "Opening…" : "View / Download"}
                  </button>

                  {canDelete && !isConfirming && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(att.id)}
                      disabled={deletingId === att.id}
                      className="min-h-11 lg:min-h-9 px-2.5 rounded border border-hairline bg-surface hover:bg-surface-hover text-xs font-semibold text-muted hover:text-negative disabled:opacity-60 cursor-pointer"
                    >
                      Delete
                    </button>
                  )}

                  {canDelete && isConfirming && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDelete(att.id)}
                        disabled={deletingId === att.id}
                        className="bh-btn-danger min-h-11 lg:min-h-9 px-2.5 py-1 text-xs"
                      >
                        {deletingId === att.id ? "Deleting…" : "Confirm delete"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        disabled={deletingId === att.id}
                        className="min-h-11 lg:min-h-9 px-2.5 rounded border border-hairline bg-surface text-xs font-medium text-muted hover:text-foreground cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {canUpload && (
        <form onSubmit={handleUpload} className="mt-3 space-y-2 border-t border-hairline pt-3">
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
              className="block w-full text-xs text-muted file:mr-3 file:min-h-11 lg:file:min-h-9 file:rounded file:border file:border-hairline file:bg-surface-alt file:px-3 file:py-1 file:text-xs file:font-semibold file:text-foreground hover:file:bg-surface-hover cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-1">
            <p className="text-[11px] text-muted">
              Receipts are private and visible only to you and, if sharing is on, the CA.
            </p>

            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="bh-btn-primary text-xs"
            >
              {uploading ? "Uploading receipt…" : "Upload receipt"}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="bh-toast-error text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
