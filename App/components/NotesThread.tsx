"use client";

import { useEffect, useState, useTransition } from "react";
import {
  createNote,
  deleteNote,
  getNotesForEntry,
  setNoteStatus,
  updateNoteBody,
  type NoteWithReplies,
} from "@/app/actions/notes";
import { formatDateTimeIST } from "@/lib/dates";
import { authorDisplay, canChangeNoteStatus, canDeleteNote, canEditNote } from "@/lib/notes";
import type { Role } from "@/lib/types";

const btnClass =
  "min-h-9 rounded-lg border border-surface-border px-2.5 py-1 text-xs font-medium hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50";

interface Props {
  targetType: "transaction" | "income";
  targetId: string;
  currentUserId: string;
  role: Role;
  customerId?: string;
  onCountChange?: (count: number) => void;
}

export function NotesThread({ targetType, targetId, currentUserId, role, customerId, onCountChange }: Props) {
  const [notes, setNotes] = useState<NoteWithReplies[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newBody, setNewBody] = useState("");
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [pending, startTransition] = useTransition();

  async function loadNotes() {
    const res = await getNotesForEntry(targetType, targetId, customerId);
    if (res.ok) {
      setNotes(res.notes);
      const openCount = res.notes.filter((n) => n.status === "open").length;
      onCountChange?.(openCount);
    } else {
      setError(res.error);
    }
  }

  useEffect(() => {
    let cancelled = false;
    getNotesForEntry(targetType, targetId, customerId).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setNotes(res.notes);
        const openCount = res.notes.filter((n) => n.status === "open").length;
        onCountChange?.(openCount);
      } else {
        setError(res.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [targetType, targetId, customerId, onCountChange]);

  function handleCreateTop(e: React.FormEvent) {
    e.preventDefault();
    if (!newBody.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await createNote({ targetType, targetId, body: newBody });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setNewBody("");
      await loadNotes();
    });
  }

  function handleReply(parentId: string, e: React.FormEvent) {
    e.preventDefault();
    if (!replyBody.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await createNote({
        targetType,
        targetId,
        body: replyBody,
        parentNoteId: parentId,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setReplyBody("");
      setReplyingTo(null);
      await loadNotes();
    });
  }

  function handleSaveEdit(id: string, loadedUpdatedAt: string) {
    if (!editText.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await updateNoteBody(id, loadedUpdatedAt, editText);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setEditingId(null);
      setEditText("");
      await loadNotes();
    });
  }

  function handleToggleStatus(id: string, loadedUpdatedAt: string, currentStatus: "open" | "resolved") {
    const nextStatus = currentStatus === "open" ? "resolved" : "open";
    setError(null);
    startTransition(async () => {
      const res = await setNoteStatus(id, loadedUpdatedAt, nextStatus);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      await loadNotes();
    });
  }

  function handleDelete(id: string, loadedUpdatedAt: string) {
    setError(null);
    startTransition(async () => {
      const res = await deleteNote(id, loadedUpdatedAt);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      await loadNotes();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-foreground">
          Notes & Remarks ({notes ? notes.length : "…"})
        </h4>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-alert-red/60 bg-red-950/40 p-2.5 text-xs text-red-200">
          <span aria-hidden="true">⚠ </span>{error}
        </p>
      )}

      {notes === null && <p className="text-xs text-foreground-muted">Loading notes…</p>}

      {notes !== null && notes.length === 0 && (
        <p className="rounded-lg border border-surface-border bg-background/50 p-3 text-xs text-foreground-muted">
          No notes on this entry yet. Both Auditor and Customer can leave remarks.
        </p>
      )}

      {notes && notes.length > 0 && (
        <ul className="space-y-3">
          {notes.map((note) => {
            const author = authorDisplay(note.author_id, currentUserId, role);
            const canStatus = canChangeNoteStatus(note, currentUserId, role);
            const canEdit = canEditNote(note, currentUserId);
            const canDel = canDeleteNote(note, currentUserId);
            const isEditing = editingId === note.id;

            return (
              <li
                key={note.id}
                className={`rounded-xl border p-3 text-sm ${
                  note.status === "open"
                    ? "border-amber-500/40 bg-amber-950/20"
                    : "border-surface-border bg-background"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">{author.label}</span>
                    <span className="text-xs text-foreground-muted">{formatDateTimeIST(note.created_at)}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase ${
                        note.status === "open"
                          ? "border border-amber-500/60 bg-amber-950/50 text-amber-200"
                          : "border border-emerald-500/60 bg-emerald-950/50 text-emerald-200"
                      }`}
                    >
                      {note.status === "open" ? "Open" : "Resolved"}
                    </span>

                    {canStatus && (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(note.id, note.updated_at, note.status)}
                        disabled={pending}
                        className={btnClass}
                      >
                        {note.status === "open" ? "Mark resolved" : "Re-open"}
                      </button>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-2 space-y-2">
                    <textarea
                      rows={2}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="w-full rounded-lg border border-surface-border bg-surface px-2.5 py-1.5 text-sm"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(note.id, note.updated_at)}
                        disabled={pending}
                        className={btnClass}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => { setEditingId(null); setEditText(""); }}
                        className={btnClass}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap break-words text-foreground">{note.body}</p>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => { setReplyingTo(replyingTo === note.id ? null : note.id); setReplyBody(""); }}
                    className="text-blue-400 hover:underline"
                  >
                    Reply
                  </button>
                  {canEdit && !isEditing && (
                    <button
                      type="button"
                      onClick={() => { setEditingId(note.id); setEditText(note.body); }}
                      className="text-foreground-muted hover:underline"
                    >
                      Edit
                    </button>
                  )}
                  {canDel && (
                    <button
                      type="button"
                      onClick={() => handleDelete(note.id, note.updated_at)}
                      disabled={pending}
                      className="text-red-400 hover:underline"
                    >
                      Retract
                    </button>
                  )}
                </div>

                {/* Replies */}
                {note.replies && note.replies.length > 0 && (
                  <ul className="mt-3 space-y-2 border-l-2 border-surface-border pl-3">
                    {note.replies.map((reply) => {
                      const repAuthor = authorDisplay(reply.author_id, currentUserId, role);
                      const repCanEdit = canEditNote(reply, currentUserId);
                      const repCanDel = canDeleteNote(reply, currentUserId);
                      const isRepEditing = editingId === reply.id;

                      return (
                        <li key={reply.id} className="text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground">{repAuthor.label}</span>
                            <span className="text-foreground-muted">{formatDateTimeIST(reply.created_at)}</span>
                          </div>

                          {isRepEditing ? (
                            <div className="mt-1 space-y-2">
                              <textarea
                                rows={2}
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                className="w-full rounded-lg border border-surface-border bg-surface px-2 py-1 text-xs"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSaveEdit(reply.id, reply.updated_at)}
                                  disabled={pending}
                                  className={btnClass}
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setEditingId(null); setEditText(""); }}
                                  className={btnClass}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-1 whitespace-pre-wrap break-words text-foreground">{reply.body}</p>
                          )}

                          <div className="mt-1 flex gap-2">
                            {repCanEdit && !isRepEditing && (
                              <button
                                type="button"
                                onClick={() => { setEditingId(reply.id); setEditText(reply.body); }}
                                className="text-foreground-muted hover:underline"
                              >
                                Edit
                              </button>
                            )}
                            {repCanDel && (
                              <button
                                type="button"
                                onClick={() => handleDelete(reply.id, reply.updated_at)}
                                disabled={pending}
                                className="text-red-400 hover:underline"
                              >
                                Retract
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Inline reply form */}
                {replyingTo === note.id && (
                  <form onSubmit={(e) => handleReply(note.id, e)} className="mt-3 space-y-2 border-t border-surface-border pt-2">
                    <label htmlFor={`reply-${note.id}`} className="sr-only">Reply to note</label>
                    <textarea
                      id={`reply-${note.id}`}
                      autoFocus
                      rows={2}
                      maxLength={2000}
                      placeholder="Write a reply…"
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      className="w-full rounded-lg border border-surface-border bg-surface px-2.5 py-1.5 text-xs text-foreground placeholder:text-foreground-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    />
                    <div className="flex gap-2">
                      <button type="submit" disabled={pending || !replyBody.trim()} className={btnClass}>
                        {pending ? "Sending…" : "Send reply"}
                      </button>
                      <button type="button" onClick={() => setReplyingTo(null)} className={btnClass}>
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* New top-level note form */}
      <form onSubmit={handleCreateTop} className="rounded-xl border border-surface-border bg-background p-3">
        <label htmlFor="new-note-body" className="block text-xs font-semibold text-foreground mb-1.5">
          Leave a note / query on this entry
        </label>
        <textarea
          id="new-note-body"
          rows={2}
          maxLength={2000}
          placeholder="Ask a question or leave an audit remark…"
          value={newBody}
          onChange={(e) => setNewBody(e.target.value)}
          className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-foreground-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <div className="mt-2 flex justify-end">
          <button
            type="submit"
            disabled={pending || !newBody.trim()}
            className="min-h-9 rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-white hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"
          >
            {pending ? "Posting…" : "Post note"}
          </button>
        </div>
      </form>
    </div>
  );
}
