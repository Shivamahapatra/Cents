import { describe, expect, it } from "vitest";
import {
  BUCKETS_EXPORT_COLUMNS,
  INCOME_EXPORT_COLUMNS,
  NOTES_EXPORT_COLUMNS,
  SPENDING_EXPORT_COLUMNS,
  type BucketExportItem,
  type IncomeExportItem,
  type NoteExportItem,
  type SpendingExportItem,
} from "@/lib/exportColumns";

describe("exportColumns configuration", () => {
  it("extracts all income fields accurately", () => {
    const item: IncomeExportItem = {
      id: "inc-1",
      entry_date: "2026-05-15",
      amount_paise: 5000000,
      tds_paise: 500000,
      source: "Consulting",
      client: "Alpha Corp",
      invoice_number: "INV-2026-001",
      tax_flag: "business",
      note: "Contract work",
      deleted_at: null,
      created_at: "2026-05-15T10:00:00Z",
      updated_at: "2026-05-15T10:00:00Z",
      notes_count: 2,
    };

    const row = INCOME_EXPORT_COLUMNS.map((c) => c.getValue(item));
    expect(row[0]).toBe("2026-05-15"); // Date
    expect(row[1]).toBe(5000000);     // Gross paise
    expect(row[2]).toBe(500000);      // TDS paise
    expect(row[3]).toBe(4500000);     // Received paise
    expect(row[4]).toBe("Consulting");
    expect(row[5]).toBe("Alpha Corp");
    expect(row[6]).toBe("INV-2026-001");
    expect(row[7]).toBe("Business");
    expect(row[8]).toBe("Contract work");
    expect(row[9]).toBe("Active");
    expect(row[12]).toBe(2);
    expect(row[13]).toBe("inc-1");
  });

  it("extracts all spending fields accurately and labels deleted items", () => {
    const item: SpendingExportItem = {
      id: "sp-1",
      entry_date: "2026-05-20",
      amount_paise: 45000,
      category_path: "Expenses › Groceries",
      tax_flag: "personal",
      from_emergency: true,
      payment_method: "UPI",
      note: "Weekly groceries",
      deleted_at: "2026-05-25T12:00:00Z",
      created_at: "2026-05-20T10:00:00Z",
      updated_at: "2026-05-25T12:00:00Z",
      notes_count: 0,
    };

    const row = SPENDING_EXPORT_COLUMNS.map((c) => c.getValue(item));
    expect(row[0]).toBe("2026-05-20");
    expect(row[1]).toBe(45000);
    expect(row[2]).toBe("Expenses › Groceries");
    expect(row[3]).toBe("Personal");
    expect(row[4]).toBe("Yes");
    expect(row[5]).toBe("UPI");
    expect(row[7]).toBe("Deleted on 2026-05-25");
  });

  it("extracts all notes fields accurately", () => {
    const item: NoteExportItem = {
      id: "note-1",
      created_at: "2026-06-01T14:30:00Z",
      target_type: "Spending",
      target_date: "2026-05-20",
      target_amount_paise: 150000,
      author_label: "Auditor",
      body: "Need invoice copy for GST input credit.",
      status: "open",
      reply_to: "Top-level note",
    };

    const row = NOTES_EXPORT_COLUMNS.map((c) => c.getValue(item));
    expect(row[0]).toBe("2026-06-01T14:30:00Z");
    expect(row[1]).toBe("Spending");
    expect(row[4]).toBe("Auditor");
    expect(row[5]).toBe("Need invoice copy for GST input credit.");
    expect(row[6]).toBe("Open");
    expect(row[7]).toBe("Top-level note");
  });

  it("extracts bucket fields accurately", () => {
    const item: BucketExportItem = {
      id: "b-1",
      name: "Groceries",
      path: "Expenses › Groceries",
      kind_label: "Expenses",
      status: "Active",
      sort_order: 1,
    };

    const row = BUCKETS_EXPORT_COLUMNS.map((c) => c.getValue(item));
    expect(row[0]).toBe("Groceries");
    expect(row[1]).toBe("Expenses › Groceries");
    expect(row[2]).toBe("Expenses");
    expect(row[3]).toBe("Active");
    expect(row[4]).toBe(1);
  });
});

