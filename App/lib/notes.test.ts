import { describe, expect, it } from "vitest";
import { authorDisplay, canChangeNoteStatus, canDeleteNote, canEditNote } from "@/lib/notes";

describe("note permissions and author display", () => {
  const auditorId = "auditor-uuid-1111";
  const ownerId = "owner-uuid-2222";

  const auditorTopNote = {
    parent_note_id: null,
    author_id: auditorId,
    deleted_at: null,
  };

  const ownerReply = {
    parent_note_id: "some-parent-uuid",
    author_id: ownerId,
    deleted_at: null,
  };

  const deletedNote = {
    parent_note_id: null,
    author_id: auditorId,
    deleted_at: "2026-11-05T00:00:00Z",
  };

  describe("canEditNote", () => {
    it("allows authors to edit their own active notes", () => {
      expect(canEditNote(auditorTopNote, auditorId)).toBe(true);
      expect(canEditNote(ownerReply, ownerId)).toBe(true);
    });

    it("prevents editing someone else's note", () => {
      expect(canEditNote(auditorTopNote, ownerId)).toBe(false);
      expect(canEditNote(ownerReply, auditorId)).toBe(false);
    });

    it("prevents editing deleted notes", () => {
      expect(canEditNote(deletedNote, auditorId)).toBe(false);
    });
  });

  describe("canDeleteNote", () => {
    it("allows authors to delete their own notes", () => {
      expect(canDeleteNote(auditorTopNote, auditorId)).toBe(true);
      expect(canDeleteNote(ownerReply, ownerId)).toBe(true);
    });

    it("prevents owner from deleting auditor notes", () => {
      expect(canDeleteNote(auditorTopNote, ownerId)).toBe(false);
    });

    it("prevents deleting already deleted notes", () => {
      expect(canDeleteNote(deletedNote, auditorId)).toBe(false);
    });
  });

  describe("canChangeNoteStatus", () => {
    it("allows auditor to change status on her own top-level notes", () => {
      expect(canChangeNoteStatus(auditorTopNote, auditorId, "auditor")).toBe(true);
    });

    it("allows owner to change status on auditor top-level notes", () => {
      expect(canChangeNoteStatus(auditorTopNote, ownerId, "admin")).toBe(true);
    });

    it("prevents changing status on replies", () => {
      expect(canChangeNoteStatus(ownerReply, ownerId, "admin")).toBe(false);
      expect(canChangeNoteStatus(ownerReply, auditorId, "auditor")).toBe(false);
    });

    it("prevents changing status on deleted notes", () => {
      expect(canChangeNoteStatus(deletedNote, ownerId, "admin")).toBe(false);
    });
  });

  describe("authorDisplay", () => {
    it("displays 'You (Owner)' when viewed by owner", () => {
      const d = authorDisplay(ownerId, ownerId, "admin");
      expect(d.isYou).toBe(true);
      expect(d.label).toBe("You (Owner)");
    });

    it("displays 'Auditor' when owner views auditor note", () => {
      const d = authorDisplay(auditorId, ownerId, "admin");
      expect(d.isYou).toBe(false);
      expect(d.label).toBe("Auditor");
    });

    it("displays 'Owner' when auditor views owner note", () => {
      const d = authorDisplay(ownerId, auditorId, "auditor");
      expect(d.isYou).toBe(false);
      expect(d.label).toBe("Owner");
    });

    it("displays 'You (Auditor)' when viewed by auditor", () => {
      const d = authorDisplay(auditorId, auditorId, "auditor");
      expect(d.isYou).toBe(true);
      expect(d.label).toBe("You (Auditor)");
    });
  });
});
