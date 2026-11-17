"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { EntryAttachments } from "@/components/EntryAttachments";
import { NotesThread } from "@/components/NotesThread";
import { categoryPath } from "@/lib/categories";
import { formatDate } from "@/lib/dates";
import { fyLabel, type FinancialYearInfo } from "@/lib/financialYear";
import type { LedgerEntry } from "@/lib/ledger";
import { formatRupees } from "@/lib/money";
import type { CategoryRow, Role } from "@/lib/types";

interface Props {
  entries: LedgerEntry[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
  categories: CategoryRow[];
  fys: FinancialYearInfo[];
  currentUserId: string;
  role: Role;
  basePath?: string;
  incomeBasePath?: string;
  spendingBasePath?: string;
}

export function LedgerView({
  entries,
  totalCount,
  currentPage,
  pageSize,
  categories,
  fys,
  currentUserId,
  role,
  basePath = "/ledger",
  incomeBasePath = "/income",
  spendingBasePath = "/transactions",
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [activeEntry, setActiveEntry] = useState<LedgerEntry | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  // Read current filters
  const selectedFy = searchParams.get("fy") || fys[0]?.code || "";
  const fromDate = searchParams.get("from") || "";
  const toDate = searchParams.get("to") || "";
  const typeFilter = searchParams.get("type") || "all";
  const categoryFilter = searchParams.get("category") || "";
  const taxFilter = searchParams.get("tax") || "all";
  const emergencyFilter = searchParams.get("emergency") === "1";
  const openNotesFilter = searchParams.get("open_notes") === "1";
  const showDeleted = searchParams.get("deleted") === "1";
  const searchQuery = searchParams.get("q") || "";

  const [searchInput, setSearchInput] = useState(searchQuery);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  function updateQuery(patches: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patches)) {
      if (v === null || v === "") {
        params.delete(k);
      } else {
        params.set(k, v);
      }
    }
    // Reset to page 1 on filter changes unless page itself was specified
    if (!("page" in patches)) {
      params.delete("page");
    }
    router.push(`${basePath}?${params.toString()}`);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    updateQuery({ q: searchInput.trim() || null });
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  return (
    <div className="space-y-4">
      {/* Search and Filter Bar */}
      <div className="rounded-xl border border-surface-border bg-surface p-4 shadow-sm">
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <input
            type="search"
            maxLength={100}
            placeholder="Search notes, sources, clients, invoices, payment methods…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full min-h-11 rounded-lg border border-surface-border bg-background px-3 text-sm text-foreground placeholder:text-foreground-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          <button
            type="submit"
            className="min-h-11 rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hover"
          >
            Search
          </button>
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`min-h-11 rounded-lg border px-3 text-xs font-semibold ${
              showFilters || categoryFilter || taxFilter !== "all" || emergencyFilter || openNotesFilter || showDeleted || fromDate
                ? "border-accent bg-accent/10 text-accent"
                : "border-surface-border bg-surface text-foreground-muted hover:text-foreground"
            }`}
          >
            Filters {showFilters ? "▲" : "▼"}
          </button>
        </form>

        {/* Collapsible Filter Panel */}
        {showFilters && (
          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-surface-border pt-4 sm:grid-cols-2 md:grid-cols-3">
            {/* FY / Range */}
            <div>
              <label htmlFor="fy-select" className="block text-xs font-medium text-foreground-muted mb-1">
                Financial Year
              </label>
              <select
                id="fy-select"
                value={fromDate && toDate ? "custom" : selectedFy}
                onChange={(e) => {
                  if (e.target.value === "custom") {
                    // keep custom or leave as is
                  } else {
                    updateQuery({ fy: e.target.value, from: null, to: null });
                  }
                }}
                className="w-full min-h-10 rounded-lg border border-surface-border bg-background px-2.5 text-xs text-foreground"
              >
                {fys.map((f) => (
                  <option key={f.code} value={f.code}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Type */}
            <div>
              <label htmlFor="type-select" className="block text-xs font-medium text-foreground-muted mb-1">
                Entry Type
              </label>
              <select
                id="type-select"
                value={typeFilter}
                onChange={(e) => updateQuery({ type: e.target.value === "all" ? null : e.target.value })}
                className="w-full min-h-10 rounded-lg border border-surface-border bg-background px-2.5 text-xs text-foreground"
              >
                <option value="all">All (Income & Spending)</option>
                <option value="income">Income only</option>
                <option value="spend">Spending only</option>
              </select>
            </div>

            {/* Tax Flag */}
            <div>
              <label htmlFor="tax-select" className="block text-xs font-medium text-foreground-muted mb-1">
                Tax Flag
              </label>
              <select
                id="tax-select"
                value={taxFilter}
                onChange={(e) => updateQuery({ tax: e.target.value === "all" ? null : e.target.value })}
                className="w-full min-h-10 rounded-lg border border-surface-border bg-background px-2.5 text-xs text-foreground"
              >
                <option value="all">All Tax Flags</option>
                <option value="personal">Personal</option>
                <option value="business">Business</option>
                <option value="unsure">Unsure</option>
              </select>
            </div>

            {/* Category Filter */}
            <div>
              <label htmlFor="category-select" className="block text-xs font-medium text-foreground-muted mb-1">
                Category (includes sub-buckets)
              </label>
              <select
                id="category-select"
                value={categoryFilter}
                onChange={(e) => updateQuery({ category: e.target.value || null })}
                className="w-full min-h-10 rounded-lg border border-surface-border bg-background px-2.5 text-xs text-foreground"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {categoryPath(c.id, categoryMap)}
                  </option>
                ))}
              </select>
            </div>

            {/* Custom Dates */}
            <div>
              <label className="block text-xs font-medium text-foreground-muted mb-1">Custom Dates</label>
              <div className="flex items-center gap-1">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => updateQuery({ from: e.target.value || null, fy: null })}
                  className="w-full min-h-10 rounded-lg border border-surface-border bg-background px-2 text-xs"
                />
                <span className="text-foreground-muted text-xs">to</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => updateQuery({ to: e.target.value || null, fy: null })}
                  className="w-full min-h-10 rounded-lg border border-surface-border bg-background px-2 text-xs"
                />
              </div>
            </div>

            {/* Checkbox Toggles */}
            <div className="flex flex-col justify-end space-y-2">
              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={openNotesFilter}
                  onChange={(e) => updateQuery({ open_notes: e.target.checked ? "1" : null })}
                  className="h-4 w-4 rounded border-surface-border text-accent focus:ring-accent"
                />
                <span className="font-medium text-foreground">Has open notes</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={emergencyFilter}
                  onChange={(e) => updateQuery({ emergency: e.target.checked ? "1" : null })}
                  className="h-4 w-4 rounded border-surface-border text-accent focus:ring-accent"
                />
                <span className="font-medium text-foreground">Emergency fund only</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={showDeleted}
                  onChange={(e) => updateQuery({ deleted: e.target.checked ? "1" : null })}
                  className="h-4 w-4 rounded border-surface-border text-accent focus:ring-accent"
                />
                <span className="font-medium text-foreground">Show deleted</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Summary Header */}
      <div className="flex items-center justify-between text-xs text-foreground-muted px-1">
        <span>
          Showing {entries.length} of {totalCount} {totalCount === 1 ? "entry" : "entries"} (
          {fromDate && toDate ? `${formatDate(fromDate)} – ${formatDate(toDate)}` : fyLabel(selectedFy)})
        </span>
        {searchQuery && (
          <button
            type="button"
            onClick={() => { setSearchInput(""); updateQuery({ q: null }); }}
            className="text-blue-400 hover:underline"
          >
            Clear search “{searchQuery}”
          </button>
        )}
      </div>

      {/* Entries List */}
      {entries.length === 0 ? (
        <div className="rounded-xl border border-surface-border bg-surface p-12 text-center">
          <p className="text-base font-semibold">No ledger entries match these filters</p>
          <p className="mt-1 text-xs text-foreground-muted">
            Try adjusting your search criteria, switching financial years, or clearing filters.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {entries.map((row) => {
            const isInc = row.kind === "income";
            const isDel = row.deleted_at !== null;
            const monthCode = row.entry_date.slice(0, 7);

            return (
              <li
                key={`${row.kind}-${row.id}`}
                className={`rounded-xl border p-4 shadow-sm transition-all hover:border-accent/40 ${
                  isDel
                    ? "border-amber-900/40 bg-surface/50 opacity-75"
                    : "border-surface-border bg-surface"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-foreground-muted">{formatDate(row.entry_date)}</span>
                      <span
                        className={`rounded px-1.5 py-0.2 text-[10px] font-semibold uppercase ${
                          isInc ? "bg-emerald-950/70 text-emerald-300" : "bg-blue-950/70 text-blue-300"
                        }`}
                      >
                        {isInc ? "Income" : "Spend"}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.2 text-[10px] font-semibold uppercase ${
                          row.tax_flag === "business"
                            ? "border border-purple-800 bg-purple-950/50 text-purple-200"
                            : row.tax_flag === "personal"
                            ? "border border-slate-700 bg-slate-800 text-slate-300"
                            : "border border-amber-800 bg-amber-950/50 text-amber-200"
                        }`}
                      >
                        {row.tax_flag}
                      </span>
                      {row.from_emergency && (
                        <span className="rounded border border-amber-500/50 bg-amber-950/40 px-1.5 py-0.2 text-[10px] font-semibold text-amber-200">
                          🚨 Emergency
                        </span>
                      )}
                      {isDel && (
                        <span className="rounded border border-red-500/50 bg-red-950/40 px-1.5 py-0.2 text-[10px] font-semibold text-red-200">
                          🗑 Deleted
                        </span>
                      )}
                    </div>

                    <p className={`mt-1 font-semibold ${isDel ? "line-through text-foreground-muted" : "text-foreground"}`}>
                      {isInc ? row.source : row.category_path || "Unknown Category"}
                    </p>

                    <div className="mt-0.5 space-y-0.5 text-xs text-foreground-muted">
                      {isInc && (row.client || row.invoice_number) && (
                        <p>{[row.client, row.invoice_number && `Inv: ${row.invoice_number}`].filter(Boolean).join(" · ")}</p>
                      )}
                      {!isInc && row.payment_method && <p>Method: {row.payment_method}</p>}
                      {row.note && <p className="italic">“{row.note}”</p>}
                    </div>
                  </div>

                  {/* Amount */}
                  <div className="shrink-0 text-right">
                    <p className={`text-base font-bold sm:text-lg ${isDel ? "line-through" : isInc ? "text-emerald-400" : "text-foreground"}`}>
                      {isInc ? "+" : "−"}
                      {formatRupees(row.amount_paise)}
                    </p>
                    {isInc && (row.tds_paise ?? 0) > 0 && (
                      <p className="text-[11px] text-foreground-muted">
                        Recv: {formatRupees(row.amount_paise - row.tds_paise!)} (TDS {formatRupees(row.tds_paise!)})
                      </p>
                    )}
                  </div>
                </div>

                {/* Card Action Row */}
                <div className="mt-3 flex flex-wrap items-center justify-between border-t border-surface-border pt-2 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveEntry(row)}
                      className="font-semibold text-blue-400 hover:underline"
                    >
                      View details & remarks →
                    </button>
                    {(row.attachments_count ?? 0) > 0 && (
                      <span className="rounded-full bg-blue-950/60 border border-blue-500/60 px-2 py-0.5 text-[11px] font-bold text-blue-200">
                        📎 {row.attachments_count} {row.attachments_count === 1 ? "receipt" : "receipts"}
                      </span>
                    )}
                    {row.open_notes_count > 0 && (
                      <span className="rounded-full bg-amber-950/60 border border-amber-500/60 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                        💬 {row.open_notes_count} open {row.open_notes_count === 1 ? "note" : "notes"}
                      </span>
                    )}
                  </div>

                  {/* Customer-only edit shortcut */}
                  {role === "customer" && (
                    <Link
                      href={isInc ? `${incomeBasePath}?month=${monthCode}` : `${spendingBasePath}?month=${monthCode}`}
                      className="text-foreground-muted hover:text-foreground"
                    >
                      Edit on {isInc ? "Income" : "Spending"} page ↗
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => updateQuery({ page: String(currentPage - 1) })}
            className="min-h-10 rounded-lg border border-surface-border px-3 text-xs font-semibold disabled:opacity-40"
          >
            ← Previous
          </button>
          <span className="text-xs text-foreground-muted">
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => updateQuery({ page: String(currentPage + 1) })}
            className="min-h-10 rounded-lg border border-surface-border px-3 text-xs font-semibold disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      )}

      {/* Detail Slide-Over Modal */}
      {activeEntry && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center p-0 sm:p-4"
          onClick={(e) => e.target === e.currentTarget && setActiveEntry(null)}
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-surface-border bg-surface p-5 shadow-2xl sm:rounded-2xl sm:p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-surface-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  {activeEntry.kind === "income" ? "Income Entry" : "Spending Entry"}
                </h3>
                <p className="text-xs text-foreground-muted">
                  ID: {activeEntry.id} · {formatDate(activeEntry.entry_date)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveEntry(null)}
                aria-label="Close"
                className="text-foreground-muted hover:text-foreground text-lg"
              >
                ✕
              </button>
            </div>

            {/* Entry Details Summary */}
            <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 rounded-xl border border-surface-border bg-background p-3.5">
              <div>
                <dt className="text-foreground-muted">Amount</dt>
                <dd className="text-sm font-bold text-foreground">
                  {formatRupees(activeEntry.amount_paise)}
                </dd>
              </div>
              {activeEntry.kind === "income" && (
                <>
                  <div>
                    <dt className="text-foreground-muted">TDS Withheld</dt>
                    <dd className="text-sm font-medium text-foreground">
                      {formatRupees(activeEntry.tds_paise ?? 0)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-foreground-muted">Net Received</dt>
                    <dd className="text-sm font-bold text-emerald-400">
                      {formatRupees(activeEntry.amount_paise - (activeEntry.tds_paise ?? 0))}
                    </dd>
                  </div>
                </>
              )}
              <div>
                <dt className="text-foreground-muted">Tax Flag</dt>
                <dd className="text-sm font-medium capitalize text-foreground">
                  {activeEntry.tax_flag}
                </dd>
              </div>
              <div>
                <dt className="text-foreground-muted">
                  {activeEntry.kind === "income" ? "Source" : "Category"}
                </dt>
                <dd className="text-sm font-semibold text-foreground">
                  {activeEntry.kind === "income"
                    ? activeEntry.source
                    : activeEntry.category_path || "—"}
                </dd>
              </div>
              {activeEntry.kind === "income" && activeEntry.client && (
                <div>
                  <dt className="text-foreground-muted">Client</dt>
                  <dd className="text-sm font-medium text-foreground">{activeEntry.client}</dd>
                </div>
              )}
              {activeEntry.kind === "income" && activeEntry.invoice_number && (
                <div>
                  <dt className="text-foreground-muted">Invoice Number</dt>
                  <dd className="text-sm font-medium text-foreground">{activeEntry.invoice_number}</dd>
                </div>
              )}
              {activeEntry.kind === "spend" && activeEntry.payment_method && (
                <div>
                  <dt className="text-foreground-muted">Payment Method</dt>
                  <dd className="text-sm font-medium text-foreground">{activeEntry.payment_method}</dd>
                </div>
              )}
              {activeEntry.kind === "spend" && activeEntry.from_emergency && (
                <div>
                  <dt className="text-foreground-muted">Emergency Fund</dt>
                  <dd className="text-sm font-semibold text-amber-300">Yes</dd>
                </div>
              )}
              {activeEntry.deleted_at && (
                <div className="col-span-full">
                  <dt className="text-red-400 font-semibold">Status</dt>
                  <dd className="text-red-300">Soft-deleted</dd>
                </div>
              )}
              {activeEntry.note && (
                <div className="col-span-full">
                  <dt className="text-foreground-muted">Note</dt>
                  <dd className="text-xs text-foreground mt-0.5">{activeEntry.note}</dd>
                </div>
              )}
            </dl>

            {/* Receipts & Bills */}
            <div className="border-t border-surface-border pt-3">
              <EntryAttachments
                targetType={activeEntry.kind === "income" ? "income" : "transaction"}
                targetId={activeEntry.id}
                customerId={activeEntry.customer_id}
                canUpload={role === "customer" && !activeEntry.deleted_at}
                canDelete={role === "customer"}
                onCountChange={(cnt) => {
                  setActiveEntry((prev) => (prev ? { ...prev, attachments_count: cnt } : null));
                }}
              />
            </div>

            {/* CA Notes Thread */}
            <div className="border-t border-surface-border pt-3">
              <NotesThread
                targetType={activeEntry.kind === "income" ? "income" : "transaction"}
                targetId={activeEntry.id}
                currentUserId={currentUserId}
                role={role}
                customerId={activeEntry.customer_id}
                onCountChange={(cnt) => {
                  setActiveEntry((prev) => (prev ? { ...prev, open_notes_count: cnt } : null));
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
