import type { CaNoteRow, Role } from "@/lib/types";

/**
 * Pure functions determining allowed actions on a note for each role and user.
 * Aligns with the database triggers and RLS policies.
 */

/** True only if this user is allowed to edit the body of the note. */
export function canEditNote(
  note: { author_id: string; deleted_at?: string | null },
  userId: string,
): boolean {
  if (note.deleted_at !== null && note.deleted_at !== undefined) return false;
  return note.author_id === userId;
}

/** True only if this user is allowed to retract (soft-delete) the note. */
export function canDeleteNote(
  note: { author_id: string; deleted_at?: string | null },
  userId: string,
): boolean {
  if (note.deleted_at !== null && note.deleted_at !== undefined) return false;
  // A user may only delete their own notes; a customer cannot delete the auditor's notes.
  return note.author_id === userId;
}

/** True only if this user is allowed to change the status (open / resolved) of the note. */
export function canChangeNoteStatus(
  note: { parent_note_id?: string | null; author_id: string; deleted_at?: string | null },
  userId: string,
  role: Role,
): boolean {
  if (note.deleted_at !== null && note.deleted_at !== undefined) return false;
  // Status belongs only to top-level notes, not replies
  if (note.parent_note_id !== null && note.parent_note_id !== undefined) return false;

  if (role === "customer") {
    // Customer can change status on any top-level note on their ledger
    return true;
  }
  if (role === "auditor") {
    // Auditor can change status on her own notes
    return note.author_id === userId;
  }
  return false;
}

/**
 * Returns a human-friendly role label ("Customer" or "Auditor"), never exposing user emails or raw IDs.
 */
export function authorDisplay(
  authorId: string,
  currentUserId: string,
  currentUserRole: Role,
): { label: string; isYou: boolean } {
  const isYou = authorId === currentUserId;
  if (isYou) {
    const roleTitle = currentUserRole === "customer" ? "Customer" : "Auditor";
    return { label: `You (${roleTitle})`, isYou: true };
  }
  const otherTitle = currentUserRole === "customer" ? "Auditor" : "Customer";
  return { label: otherTitle, isYou: false };
}
