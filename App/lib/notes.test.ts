import { describe, expect, it } from "vitest";
import { authorDisplay, canChangeNoteStatus, canDeleteNote, canEditNote } from "@/lib/notes";

describe("note permissions and author display", () => {
  const auditorId = "auditor-uuid-1111";
  const customerId = "customer-uuid-2222";

  const auditorTopNote = {
    parent_note_id: null,
    author_id: auditorId,
    deleted_at: null,
  };

  const customerReply = {
    parent_note_id: "some-parent-uuid",
    author_id: customerId,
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
      expect(canEditNote(customerReply, customerId)).toBe(true);
    });

    it("prevents editing someone else's note", () => {
      expect(canEditNote(auditorTopNote, customerId)).toBe(false);
      expect(canEditNote(customerReply, auditorId)).toBe(false);
    });

    it("prevents editing deleted notes", () => {
      expect(canEditNote(deletedNote, auditorId)).toBe(false);
    });
  });

  describe("canDeleteNote", () => {
    it("allows authors to delete their own notes", () => {
      expect(canDeleteNote(auditorTopNote, auditorId)).toBe(true);
      expect(canDeleteNote(customerReply, customerId)).toBe(true);
    });

    it("prevents customer from deleting auditor notes", () => {
      expect(canDeleteNote(auditorTopNote, customerId)).toBe(false);
    });

    it("prevents deleting already deleted notes", () => {
      expect(canDeleteNote(deletedNote, auditorId)).toBe(false);
    });
  });

  describe("canChangeNoteStatus", () => {
    it("allows auditor to change status on her own top-level notes", () => {
      expect(canChangeNoteStatus(auditorTopNote, auditorId, "auditor")).toBe(true);
    });

    it("allows customer to change status on auditor top-level notes", () => {
      expect(canChangeNoteStatus(auditorTopNote, customerId, "customer")).toBe(true);
    });

    it("prevents changing status on replies", () => {
      expect(canChangeNoteStatus(customerReply, customerId, "customer")).toBe(false);
      expect(canChangeNoteStatus(customerReply, auditorId, "auditor")).toBe(false);
    });

    it("prevents changing status on deleted notes", () => {
      expect(canChangeNoteStatus(deletedNote, customerId, "customer")).toBe(false);
    });
  });

  describe("authorDisplay", () => {
    it("displays 'You (Customer)' when viewed by customer", () => {
      const d = authorDisplay(customerId, customerId, "customer");
      expect(d.isYou).toBe(true);
      expect(d.label).toBe("You (Customer)");
    });

    it("displays 'Auditor' when customer views auditor note", () => {
      const d = authorDisplay(auditorId, customerId, "customer");
      expect(d.isYou).toBe(false);
      expect(d.label).toBe("Auditor");
    });

    it("displays 'Customer' when auditor views customer note", () => {
      const d = authorDisplay(customerId, auditorId, "auditor");
      expect(d.isYou).toBe(false);
      expect(d.label).toBe("Customer");
    });

    it("displays 'You (Auditor)' when viewed by auditor", () => {
      const d = authorDisplay(auditorId, auditorId, "auditor");
      expect(d.isYou).toBe(true);
      expect(d.label).toBe("You (Auditor)");
    });
  });
});
