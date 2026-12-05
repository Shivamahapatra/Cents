"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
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

  const exportHref = `${basePath.endsWith("/ledger") ? basePath.replace(/\/ledger$/, "/export") : "/export"}?${
    fromDate && toDate ? `from=${fromDate}&to=${toDate}` : `fy=${selectedFy}`
  }`;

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
      {/* Search & Filter Toolbar */}
      <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-4 sm:p-5 shadow-sm space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <input
              type="search"
              maxLength={100}
              placeholder="Search notes, sources, clients, invoices, payment methods…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full min-h-11 rounded-xl border border-surface-container-highest bg-surface-container px-3.5 pr-10 text-xs sm:text-sm text-on-surface placeholder:text-outline-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container transition-all"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchInput("");
                  updateQuery({ q: null });
                }}
                className="absolute right-0 top-1/2 -translate-y-1/2 min-h-11 min-w-11 inline-flex items-center justify-center text-on-surface-variant hover:text-on-surface text-xs cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="min-h-11 px-4 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold shadow-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={`min-h-11 px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                showFilters || categoryFilter || taxFilter !== "all" || emergencyFilter || openNotesFilter || showDeleted || fromDate
                  ? "border-primary-container bg-primary-container/20 text-primary-soft"
                  : "border-surface-container-highest bg-surface-container text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <span>Filters</span>
              <span className="text-[10px]">{showFilters ? "▲" : "▼"}</span>
            </button>
            <a
              href={exportHref}
              className="min-h-11 px-3.5 rounded-xl border border-surface-container-highest bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface flex items-center gap-1.5 transition-all cursor-pointer"
              title="Export filtered records to Excel workbook (.xlsx)"
            >
              <svg className="w-4 h-4 text-secondary-emerald" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span className="hidden sm:inline">Export Excel</span>
              <span className="sm:hidden">Excel</span>
            </a>
          </div>
        </form>

        {/* Collapsible Filter Panel */}
        {showFilters && (
          <div className="pt-3 border-t border-surface-container-highest/50 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {/* Financial Year */}
            <div>
              <label htmlFor="fy-select" className="block text-xs font-semibold text-on-surface-variant uppercase tracking-wider mb-1">
                Financial Year
              </label>
              <select
                id="fy-select"
                value={fromDate && toDate ? "custom" : selectedFy}
                onChange={(e) => {
                  if (e.target.value !== "custom") {
                    updateQuery({ fy: e.target.value, from: null, to: null });
                  }
                }}
                className="w-full min-h-10 rounded-xl border border-surface-container-highest bg-surface-container px-3 text-xs text-on-surface outline-none focus:ring-1 focus:ring-primary-container cursor-pointer"
              >
                {fys.map((f) => (
                  <option key={f.code} value={f.code}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Entry Type */}
            <div>
              <label htmlFor="type-select" className="block text-xs font-semibold text-on-surface-variant uppercase tracking-wider mb-1">
                Entry Type
              </label>
              <select
                id="type-select"
                value={typeFilter}
                onChange={(e) => updateQuery({ type: e.target.value === "all" ? null : e.target.value })}
                className="w-full min-h-10 rounded-xl border border-surface-container-highest bg-surface-container px-3 text-xs text-on-surface outline-none focus:ring-1 focus:ring-primary-container cursor-pointer"
              >
                <option value="all">All (Income & Spending)</option>
                <option value="income">Income only</option>
                <option value="spend">Spending only</option>
              </select>
            </div>

            {/* Tax Flag */}
            <div>
              <label htmlFor="tax-select" className="block text-xs font-semibold text-on-surface-variant uppercase tracking-wider mb-1">
                Tax Classification
              </label>
              <select
                id="tax-select"
                value={taxFilter}
                onChange={(e) => updateQuery({ tax: e.target.value === "all" ? null : e.target.value })}
                className="w-full min-h-10 rounded-xl border border-surface-container-highest bg-surface-container px-3 text-xs text-on-surface outline-none focus:ring-1 focus:ring-primary-container cursor-pointer"
              >
                <option value="all">All Tax Flags</option>
                <option value="personal">Personal</option>
                <option value="business">Business</option>
                <option value="unsure">Unsure</option>
              </select>
            </div>

            {/* Category / Bucket */}
            <div>
              <label htmlFor="category-select" className="block text-xs font-semibold text-on-surface-variant uppercase tracking-wider mb-1">
                Category (Includes Sub-Buckets)
              </label>
              <select
                id="category-select"
                value={categoryFilter}
                onChange={(e) => updateQuery({ category: e.target.value || null })}
                className="w-full min-h-10 rounded-xl border border-surface-container-highest bg-surface-container px-3 text-xs text-on-surface outline-none focus:ring-1 focus:ring-primary-container cursor-pointer"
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
              <label className="block text-xs font-semibold text-on-surface-variant uppercase tracking-wider mb-1">
                Custom Date Range
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => updateQuery({ from: e.target.value || null, fy: null })}
                  className="w-full min-h-10 rounded-xl border border-surface-container-highest bg-surface-container px-2.5 text-xs text-on-surface"
                />
                <span className="text-on-surface-variant text-xs">to</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => updateQuery({ to: e.target.value || null, fy: null })}
                  className="w-full min-h-10 rounded-xl border border-surface-container-highest bg-surface-container px-2.5 text-xs text-on-surface"
                />
              </div>
            </div>

            {/* Toggle Flags */}
            <div className="flex flex-col justify-end space-y-2 pt-1">
              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={openNotesFilter}
                  onChange={(e) => updateQuery({ open_notes: e.target.checked ? "1" : null })}
                  className="h-4 w-4 rounded border-surface-container-highest bg-surface-container text-primary-container focus:ring-primary-container cursor-pointer"
                />
                <span className="font-medium text-on-surface">Has open audit notes</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={emergencyFilter}
                  onChange={(e) => updateQuery({ emergency: e.target.checked ? "1" : null })}
                  className="h-4 w-4 rounded border-surface-container-highest bg-surface-container text-primary-container focus:ring-primary-container cursor-pointer"
                />
                <span className="font-medium text-on-surface">Emergency fund only</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={showDeleted}
                  onChange={(e) => updateQuery({ deleted: e.target.checked ? "1" : null })}
                  className="h-4 w-4 rounded border-surface-container-highest bg-surface-container text-primary-container focus:ring-primary-container cursor-pointer"
                />
                <span className="font-medium text-on-surface">Show deleted</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Summary Header & Active Filter Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant px-1">
        <span>
          Showing <span className="font-semibold text-on-surface">{entries.length}</span> of{" "}
          <span className="font-semibold text-on-surface">{totalCount}</span>{" "}
          {totalCount === 1 ? "entry" : "entries"} (
          {fromDate && toDate ? `${formatDate(fromDate)} – ${formatDate(toDate)}` : fyLabel(selectedFy)})
        </span>
        {searchQuery && (
          <button
            type="button"
            onClick={() => {
              setSearchInput("");
              updateQuery({ q: null });
            }}
            className="text-primary-soft hover:underline cursor-pointer"
          >
            Clear search “{searchQuery}” ✕
          </button>
        )}
      </div>

      {/* Empty State */}
      {entries.length === 0 ? (
        <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-12 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-surface-container-highest bg-surface-container text-2xl" aria-hidden="true">
            📑
          </div>
          <h3 className="text-base font-bold text-on-surface">No ledger entries match these filters</h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-on-surface-variant leading-relaxed">
            Try adjusting your search criteria, switching financial years, or clearing active filters.
          </p>
        </div>
      ) : (
        <>
          {/* DESKTOP TABLE VIEW (Visible on lg: and up) */}
          <div className="hidden lg:block rounded-2xl border border-surface-container-highest/70 bg-surface-container-low overflow-hidden shadow-sm">
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container border-b border-surface-container-highest/60 text-on-surface-variant font-semibold text-[11px] uppercase tracking-wider">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Description / Entity</th>
                    <th className="py-3 px-4">Allocation Bucket</th>
                    <th className="py-3 px-4">Method / Mode</th>
                    <th className="py-3 px-4">Tax Flag</th>
                    <th className="py-3 px-4 text-right">Amount (INR)</th>
                    <th className="py-3 px-4 text-right">Remarks & Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-highest/40 text-xs">
                  {entries.map((row) => {
                    const isInc = row.kind === "income";
                    const isDel = row.deleted_at !== null;
                    const monthCode = row.entry_date.slice(0, 7);

                    return (
                      <tr
                        key={`${row.kind}-${row.id}`}
                        onClick={() => setActiveEntry(row)}
                        className={`transition-colors hover:bg-surface-container/60 cursor-pointer ${
                          isDel ? "opacity-60 bg-surface-container-lowest/40" : ""
                        }`}
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap text-on-surface font-medium">
                          {formatDate(row.entry_date)}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              isInc
                                ? "bg-secondary-emerald/15 text-secondary-emerald border border-secondary-emerald/30"
                                : "bg-primary-container/20 text-primary-soft border border-primary-container/40"
                            }`}
                          >
                            {isInc ? "Income" : "Spend"}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="flex flex-col">
                            <span className={`font-semibold text-on-surface truncate ${isDel ? "line-through text-on-surface-variant" : ""}`}>
                              {isInc ? row.source : row.category_path || "Uncategorized"}
                            </span>
                            {isInc && (row.client || row.invoice_number) && (
                              <span className="text-[11px] text-on-surface-variant truncate">
                                {[row.client, row.invoice_number && `Inv: ${row.invoice_number}`].filter(Boolean).join(" · ")}
                              </span>
                            )}
                            {row.note && (
                              <span className="text-[11px] text-on-surface-variant italic truncate">
                                “{row.note}”
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-on-surface-variant">
                          {isInc ? "—" : row.category_path || "—"}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-on-surface-variant">
                          {isInc ? "Inflow" : row.payment_method || "—"}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                              row.tax_flag === "business"
                                ? "bg-purple-950/60 text-purple-200 border border-purple-800/60"
                                : row.tax_flag === "personal"
                                ? "bg-surface-container text-on-surface-variant border border-surface-container-highest"
                                : "bg-amber-950/60 text-amber-200 border border-amber-800/60"
                            }`}
                          >
                            {row.tax_flag}
                          </span>
                          {row.from_emergency && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-alert-amber/20 text-alert-amber text-[10px] font-bold">
                              🚨 Emergency
                            </span>
                          )}
                          {row.recurring_rule_id &&
                            (role === "customer" ? (
                              <Link
                                href="/recurring"
                                onClick={(e) => e.stopPropagation()}
                                className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-primary-container/20 text-primary-soft border border-primary-container/40 text-[10px] font-bold hover:underline"
                              >
                                <span aria-hidden="true">↻</span> Recurring
                              </Link>
                            ) : (
                              <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-primary-container/20 text-primary-soft border border-primary-container/40 text-[10px] font-bold">
                                <span aria-hidden="true">↻</span> Recurring
                              </span>
                            ))}
                          {isDel && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-alert-red/20 text-alert-red text-[10px] font-bold">
                              🗑 Deleted
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums">
                          <div className="flex flex-col items-end">
                            <span
                              className={`text-sm font-bold tracking-tight tabular-nums ${
                                isDel
                                  ? "line-through text-on-surface-variant"
                                  : isInc
                                  ? "text-secondary-emerald"
                                  : "text-on-surface"
                              }`}
                            >
                              {isInc ? "+" : "−"}
                              {formatRupees(row.amount_paise)}
                            </span>
                            {isInc && (row.tds_paise ?? 0) > 0 && (
                              <span className="text-[10px] text-on-surface-variant">
                                Recv: {formatRupees(row.amount_paise - row.tds_paise!)} (TDS {formatRupees(row.tds_paise!)})
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-2">
                            {row.open_notes_count > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-alert-amber/20 border border-alert-amber/50 text-alert-amber text-[10px] font-bold">
                                💬 {row.open_notes_count} {row.open_notes_count === 1 ? "note" : "notes"}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setActiveEntry(row)}
                              className="text-primary-soft hover:underline font-semibold text-xs cursor-pointer"
                            >
                              View →
                            </button>
                            {role === "customer" && (
                              <Link
                                href={isInc ? `${incomeBasePath}?month=${monthCode}` : `${spendingBasePath}?month=${monthCode}`}
                                className="text-on-surface-variant hover:text-on-surface text-[11px] ml-1"
                                title="Edit entry"
                              >
                                Edit ↗
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* MOBILE CARDS VIEW (Visible on screen < lg) */}
          <ul className="lg:hidden space-y-3">
            {entries.map((row) => {
              const isInc = row.kind === "income";
              const isDel = row.deleted_at !== null;
              const monthCode = row.entry_date.slice(0, 7);

              return (
                <li
                  key={`${row.kind}-${row.id}`}
                  onClick={() => setActiveEntry(row)}
                  className={`rounded-2xl border p-4 shadow-sm transition-all hover:border-primary-soft/50 cursor-pointer ${
                    isDel
                      ? "border-surface-container-highest/50 bg-surface-container-low/50 opacity-60"
                      : "border-surface-container-highest/70 bg-surface-container-low"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs mb-1">
                        <span className="text-on-surface-variant text-[11px]">
                          {formatDate(row.entry_date)}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            isInc
                              ? "bg-secondary-emerald/15 text-secondary-emerald border border-secondary-emerald/30"
                              : "bg-primary-container/20 text-primary-soft border border-primary-container/40"
                          }`}
                        >
                          {isInc ? "Income" : "Spend"}
                        </span>
                        <span className="px-1.5 py-0.2 rounded-full bg-surface-container text-on-surface-variant text-[10px] font-semibold uppercase">
                          {row.tax_flag}
                        </span>
                        {row.from_emergency && (
                          <span className="px-1.5 py-0.2 rounded bg-alert-amber/20 text-alert-amber text-[10px] font-bold">
                            🚨 Emergency
                          </span>
                        )}
                        {row.recurring_rule_id && (
                          <span className="px-1.5 py-0.2 rounded bg-primary-container/20 text-primary-soft border border-primary-container/40 text-[10px] font-bold">
                            ↻ Recurring
                          </span>
                        )}
                        {isDel && (
                          <span className="px-1.5 py-0.2 rounded bg-alert-red/20 text-alert-red text-[10px] font-bold">
                            🗑 Deleted
                          </span>
                        )}
                      </div>

                      <p className={`font-semibold text-sm text-on-surface ${isDel ? "line-through text-on-surface-variant" : ""}`}>
                        {isInc ? row.source : row.category_path || "Uncategorized"}
                      </p>

                      <div className="mt-0.5 space-y-0.5 text-xs text-on-surface-variant">
                        {isInc && (row.client || row.invoice_number) && (
                          <p>{[row.client, row.invoice_number && `Inv: ${row.invoice_number}`].filter(Boolean).join(" · ")}</p>
                        )}
                        {!isInc && row.payment_method && <p>Method: {row.payment_method}</p>}
                        {row.note && <p className="italic">“{row.note}”</p>}
                      </div>
                    </div>

                    {/* Amount */}
                    <div className="shrink-0 text-right tabular-nums">
                      <p
                        className={`text-base font-bold sm:text-lg tabular-nums ${
                          isDel ? "line-through" : isInc ? "text-secondary-emerald" : "text-on-surface"
                        }`}
                      >
                        {isInc ? "+" : "−"}
                        {formatRupees(row.amount_paise)}
                      </p>
                      {isInc && (row.tds_paise ?? 0) > 0 && (
                        <p className="text-[10px] text-on-surface-variant">
                          Recv: {formatRupees(row.amount_paise - row.tds_paise!)} (TDS {formatRupees(row.tds_paise!)})
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Card Action Row */}
                  <div
                    className="mt-3 flex flex-wrap items-center justify-between border-t border-surface-container-highest/40 pt-2 text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveEntry(row)}
                        className="font-semibold text-primary-soft hover:underline cursor-pointer"
                      >
                        View remarks →
                      </button>
                      {row.open_notes_count > 0 && (
                        <span className="rounded-full bg-alert-amber/20 border border-alert-amber/50 px-2 py-0.2 text-[10px] font-bold text-alert-amber">
                          💬 {row.open_notes_count} open {row.open_notes_count === 1 ? "note" : "notes"}
                        </span>
                      )}
                    </div>

                    {role === "customer" && (
                      <Link
                        href={isInc ? `${incomeBasePath}?month=${monthCode}` : `${spendingBasePath}?month=${monthCode}`}
                        className="text-on-surface-variant hover:text-on-surface"
                      >
                        Edit on {isInc ? "Income" : "Spending"} page ↗
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => updateQuery({ page: String(currentPage - 1) })}
            className="min-h-10 px-4 rounded-xl border border-surface-container-highest bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high transition-colors disabled:opacity-40 cursor-pointer"
          >
            ← Previous
          </button>
          <span className="text-xs text-on-surface-variant">
            Page <span className="font-semibold text-on-surface">{currentPage}</span> of{" "}
            <span className="font-semibold text-on-surface">{totalPages}</span>
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => updateQuery({ page: String(currentPage + 1) })}
            className="min-h-10 px-4 rounded-xl border border-surface-container-highest bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high transition-colors disabled:opacity-40 cursor-pointer"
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-surface-container-lowest/80 backdrop-blur-md sm:items-center p-0 sm:p-4"
          onClick={(e) => e.target === e.currentTarget && setActiveEntry(null)}
        >
          <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] sm:rounded-2xl border-t sm:border border-surface-container-highest bg-surface-container-low p-5 sm:p-6 shadow-[0_20px_40px_-15px_rgba(2,6,23,0.9)] space-y-5 my-auto">
            {/* Top Indicator Glow */}
            <div
              className={`h-1 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 ${
                activeEntry.kind === "income" ? "bg-secondary-emerald" : "bg-primary-container"
              }`}
            />

            <div className="flex items-start justify-between border-b border-surface-container-highest/60 pb-3">
              <div>
                <h3 className="text-base font-bold text-on-surface">
                  {activeEntry.kind === "income" ? "Income Entry" : "Spending Entry"}
                </h3>
                <p className="text-xs text-on-surface-variant">
                  ID: <span className="font-mono text-[11px]">{activeEntry.id}</span> · {formatDate(activeEntry.entry_date)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveEntry(null)}
                aria-label="Close"
                className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 sm:w-8 sm:h-8 rounded-lg bg-surface-container border border-surface-container-highest/60 flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Entry Details Summary */}
            <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 rounded-2xl border border-surface-container-highest/60 bg-surface-container p-4 tabular-nums">
              <div>
                <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Amount</dt>
                <dd className="text-sm font-bold text-on-surface mt-0.5">
                  {formatRupees(activeEntry.amount_paise)}
                </dd>
              </div>
              {activeEntry.kind === "income" && (
                <>
                  <div>
                    <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">TDS Withheld</dt>
                    <dd className="text-sm font-medium text-on-surface mt-0.5">
                      {formatRupees(activeEntry.tds_paise ?? 0)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Net Received</dt>
                    <dd className="text-sm font-bold text-secondary-emerald mt-0.5">
                      {formatRupees(activeEntry.amount_paise - (activeEntry.tds_paise ?? 0))}
                    </dd>
                  </div>
                </>
              )}
              <div>
                <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Tax Flag</dt>
                <dd className="text-sm font-medium capitalize text-on-surface mt-0.5">
                  {activeEntry.tax_flag}
                </dd>
              </div>
              <div>
                <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">
                  {activeEntry.kind === "income" ? "Source" : "Category"}
                </dt>
                <dd className="text-sm font-semibold text-on-surface mt-0.5">
                  {activeEntry.kind === "income"
                    ? activeEntry.source
                    : activeEntry.category_path || "—"}
                </dd>
              </div>
              {activeEntry.kind === "income" && activeEntry.client && (
                <div>
                  <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Client</dt>
                  <dd className="text-sm font-medium text-on-surface mt-0.5">{activeEntry.client}</dd>
                </div>
              )}
              {activeEntry.kind === "income" && activeEntry.invoice_number && (
                <div>
                  <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Invoice Number</dt>
                  <dd className="text-sm font-medium text-on-surface mt-0.5">{activeEntry.invoice_number}</dd>
                </div>
              )}
              {activeEntry.kind === "spend" && activeEntry.payment_method && (
                <div>
                  <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Payment Method</dt>
                  <dd className="text-sm font-medium text-on-surface mt-0.5">{activeEntry.payment_method}</dd>
                </div>
              )}
              {activeEntry.kind === "spend" && activeEntry.from_emergency && (
                <div>
                  <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Emergency Fund</dt>
                  <dd className="text-sm font-semibold text-alert-amber mt-0.5">Yes</dd>
                </div>
              )}
              {activeEntry.deleted_at && (
                <div className="col-span-full">
                  <dt className="text-alert-red font-semibold uppercase text-[10px]">Status</dt>
                  <dd className="text-alert-red text-xs mt-0.5">Soft-deleted</dd>
                </div>
              )}
              {activeEntry.note && (
                <div className="col-span-full">
                  <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Note</dt>
                  <dd className="text-xs text-on-surface mt-0.5 italic">“{activeEntry.note}”</dd>
                </div>
              )}
            </dl>

            {/* CA Notes Thread */}
            <div className="border-t border-surface-container-highest/60 pt-3">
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
