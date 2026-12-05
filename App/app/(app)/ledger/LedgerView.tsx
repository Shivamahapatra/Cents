"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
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

const TAX_FLAG_BADGE: Record<string, string> = {
  business: "bh-badge-indigo",
  personal: "bh-badge",
  unsure: "bh-badge-warning",
};

function CloseIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

function PaperclipIcon({ className = "w-3 h-3" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
      />
    </svg>
  );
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
  const [hideFigures, setHideFigures] = useState(false);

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

  const isActiveEntryOpen = activeEntry !== null;
  useEffect(() => {
    if (!isActiveEntryOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setActiveEntry(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isActiveEntryOpen]);

  const exportHref = `${basePath.endsWith("/ledger") ? basePath.replace(/\/ledger$/, "/export") : "/export"}?${
    fromDate && toDate ? `from=${fromDate}&to=${toDate}` : `fy=${selectedFy}`
  }`;

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const money = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));

  function updateQuery(patches: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patches)) {
      if (v === null || v === "") {
        params.delete(k);
      } else {
        params.set(k, v);
      }
    }
    if (!("page" in patches)) {
      params.delete("page");
    }
    router.push(`${basePath}?${params.toString()}`);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    updateQuery({ q: searchInput.trim() || null });
  }

  function clearAllFilters() {
    setSearchInput("");
    updateQuery({
      q: null,
      type: null,
      tax: null,
      category: null,
      from: null,
      to: null,
      emergency: null,
      open_notes: null,
      deleted: null,
    });
  }

  const activeChips: { key: string; label: string; onClear: () => void }[] = [];
  if (searchQuery) {
    activeChips.push({
      key: "q",
      label: `Search: "${searchQuery}"`,
      onClear: () => {
        setSearchInput("");
        updateQuery({ q: null });
      },
    });
  }
  if (typeFilter !== "all") {
    activeChips.push({
      key: "type",
      label: typeFilter === "income" ? "Income only" : "Spending only",
      onClear: () => updateQuery({ type: null }),
    });
  }
  if (taxFilter !== "all") {
    activeChips.push({
      key: "tax",
      label: `Tax: ${taxFilter}`,
      onClear: () => updateQuery({ tax: null }),
    });
  }
  if (categoryFilter) {
    activeChips.push({
      key: "category",
      label: `Category: ${categoryPath(categoryFilter, categoryMap)}`,
      onClear: () => updateQuery({ category: null }),
    });
  }
  if (fromDate || toDate) {
    activeChips.push({
      key: "dates",
      label: `${fromDate ? formatDate(fromDate) : "Start"} – ${toDate ? formatDate(toDate) : "Today"}`,
      onClear: () => updateQuery({ from: null, to: null }),
    });
  }
  if (openNotesFilter) {
    activeChips.push({
      key: "open_notes",
      label: "Open remarks",
      onClear: () => updateQuery({ open_notes: null }),
    });
  }
  if (emergencyFilter) {
    activeChips.push({
      key: "emergency",
      label: "Emergency fund",
      onClear: () => updateQuery({ emergency: null }),
    });
  }
  if (showDeleted) {
    activeChips.push({
      key: "deleted",
      label: "Including deleted",
      onClear: () => updateQuery({ deleted: null }),
    });
  }

  const nonSearchFilterCount = activeChips.filter((c) => c.key !== "q").length;

  return (
    <div className="space-y-4">
      {/* Search & Filter Toolbar */}
      <div className="bh-card p-4 sm:p-5 space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-col lg:flex-row gap-2">
          <div className="relative flex-1">
            <input
              type="search"
              maxLength={100}
              aria-label="Search ledger entries"
              placeholder="Search notes, sources, clients, invoices, methods…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="bh-input min-h-11 pr-10 text-sm"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchInput("");
                  updateQuery({ q: null });
                }}
                className="absolute right-0 top-1/2 -translate-y-1/2 min-h-11 min-w-11 inline-flex items-center justify-center text-muted hover:text-foreground cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="bh-btn-primary min-h-11 text-xs">
              Search
            </button>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              className={`min-h-11 px-3.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                showFilters || nonSearchFilterCount > 0
                  ? "border-accent bg-indigo-tint text-accent"
                  : "border-hairline bg-surface text-foreground-2 hover:bg-surface-hover hover:text-foreground"
              }`}
            >
              <span>Filters{nonSearchFilterCount > 0 ? ` (${nonSearchFilterCount})` : ""}</span>
              <svg
                className={`w-3.5 h-3.5 transition-transform ${showFilters ? "rotate-180" : ""}`}
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
            {role === "customer" && (
              <button
                type="button"
                onClick={() => setHideFigures((v) => !v)}
                aria-pressed={hideFigures}
                className="bh-btn-secondary min-h-11 text-xs"
              >
                {hideFigures ? "Show figures" : "Hide figures"}
              </button>
            )}
            <a
              href={exportHref}
              className="bh-btn-secondary min-h-11 text-xs"
              title="Export filtered records to Excel workbook (.xlsx)"
            >
              <svg className="w-4 h-4 text-positive shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span className="hidden sm:inline">Export Excel</span>
              <span className="sm:hidden">Excel</span>
            </a>
          </div>
        </form>

        {/* Collapsible Filter Panel */}
        {showFilters && (
          <div className="pt-3 border-t border-hairline grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="fy-select" className="block text-[11px] font-semibold text-muted uppercase tracking-wider mb-1">
                Financial Year
              </label>
              <select
                id="fy-select"
                value={fromDate || toDate ? "custom" : selectedFy}
                onChange={(e) => {
                  if (e.target.value !== "custom") {
                    updateQuery({ fy: e.target.value, from: null, to: null });
                  }
                }}
                className="bh-select min-h-11 text-xs"
              >
                {(fromDate || toDate) && <option value="custom">Custom date range</option>}
                {fys.map((f) => (
                  <option key={f.code} value={f.code}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="type-select" className="block text-[11px] font-semibold text-muted uppercase tracking-wider mb-1">
                Entry Type
              </label>
              <select
                id="type-select"
                value={typeFilter}
                onChange={(e) => updateQuery({ type: e.target.value === "all" ? null : e.target.value })}
                className="bh-select min-h-11 text-xs"
              >
                <option value="all">All (Income & Spending)</option>
                <option value="income">Income only</option>
                <option value="spend">Spending only</option>
              </select>
            </div>

            <div>
              <label htmlFor="tax-select" className="block text-[11px] font-semibold text-muted uppercase tracking-wider mb-1">
                Tax Classification
              </label>
              <select
                id="tax-select"
                value={taxFilter}
                onChange={(e) => updateQuery({ tax: e.target.value === "all" ? null : e.target.value })}
                className="bh-select min-h-11 text-xs"
              >
                <option value="all">All Tax Flags</option>
                <option value="personal">Personal</option>
                <option value="business">Business</option>
                <option value="unsure">Unsure</option>
              </select>
            </div>

            <div>
              <label htmlFor="category-select" className="block text-[11px] font-semibold text-muted uppercase tracking-wider mb-1">
                Category
              </label>
              <select
                id="category-select"
                value={categoryFilter}
                onChange={(e) => updateQuery({ category: e.target.value || null })}
                className="bh-select min-h-11 text-xs"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {categoryPath(c.id, categoryMap)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-muted uppercase tracking-wider mb-1">
                Custom Date Range
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label="From date"
                  value={fromDate}
                  onChange={(e) => updateQuery({ from: e.target.value || null, fy: null })}
                  className="bh-input min-h-11 flex-1 px-2.5 text-xs tabular-nums"
                />
                <span className="text-muted text-xs">to</span>
                <input
                  type="date"
                  aria-label="To date"
                  value={toDate}
                  onChange={(e) => updateQuery({ to: e.target.value || null, fy: null })}
                  className="bh-input min-h-11 flex-1 px-2.5 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col justify-end">
              <label className="min-h-11 inline-flex items-center gap-2.5 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={openNotesFilter}
                  onChange={(e) => updateQuery({ open_notes: e.target.checked ? "1" : null })}
                  className="h-4 w-4 rounded border-hairline accent-accent cursor-pointer"
                />
                <span className="font-medium text-foreground">Has open audit notes</span>
              </label>

              <label className="min-h-11 inline-flex items-center gap-2.5 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={emergencyFilter}
                  onChange={(e) => updateQuery({ emergency: e.target.checked ? "1" : null })}
                  className="h-4 w-4 rounded border-hairline accent-accent cursor-pointer"
                />
                <span className="font-medium text-foreground">Emergency fund only</span>
              </label>

              <label className="min-h-11 inline-flex items-center gap-2.5 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={showDeleted}
                  onChange={(e) => updateQuery({ deleted: e.target.checked ? "1" : null })}
                  className="h-4 w-4 rounded border-hairline accent-accent cursor-pointer"
                />
                <span className="font-medium text-foreground">Show deleted</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Summary Header & Active Filter Chips */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted px-0.5 tabular-nums">
        <span>
          Showing <span className="font-semibold text-foreground">{entries.length}</span> of{" "}
          <span className="font-semibold text-foreground">{totalCount}</span>{" "}
          {totalCount === 1 ? "entry" : "entries"} (
          {fromDate && toDate ? `${formatDate(fromDate)} – ${formatDate(toDate)}` : fyLabel(selectedFy)})
        </span>
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClear}
                className="bh-badge min-h-8 lg:min-h-6 gap-1 hover:border-border-strong hover:text-foreground cursor-pointer transition-colors"
                title={`Remove ${chip.label}`}
              >
                <span>{chip.label}</span>
                <CloseIcon className="w-3 h-3 text-muted" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="min-h-8 lg:min-h-6 px-1.5 text-xs font-semibold text-accent hover:underline cursor-pointer"
            >
              Reset all
            </button>
          </div>
        )}
      </div>

      {/* Empty State */}
      {entries.length === 0 ? (
        <div className="bh-card p-10 sm:p-12 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md border border-hairline bg-surface-alt text-muted" aria-hidden="true">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <h2 className="font-heading text-lg font-semibold text-foreground">
            No ledger entries match these filters
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted leading-relaxed">
            Try adjusting your search criteria, switching financial years, or clearing active filters.
          </p>
          {activeChips.length > 0 && (
            <div className="mt-4">
              <button type="button" onClick={clearAllFilters} className="bh-btn-secondary">
                Reset filters
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* DESKTOP TABLE VIEW (6 consolidated columns, visible on lg: and up) */}
          <div className="hidden lg:block bh-card overflow-hidden">
            <div className="w-full overflow-x-auto">
              <table className="bh-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Entry</th>
                    <th>Method</th>
                    <th>Classification</th>
                    <th className="text-right">Amount</th>
                    <th className="text-right">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((row) => {
                    const isInc = row.kind === "income";
                    const isDel = row.deleted_at !== null;
                    const monthCode = row.entry_date.slice(0, 7);
                    const attachmentsCount = row.attachments_count ?? 0;

                    return (
                      <tr
                        key={`${row.kind}-${row.id}`}
                        onClick={() => setActiveEntry(row)}
                        className={`cursor-pointer ${isDel ? "opacity-60 bg-surface-alt/50" : ""}`}
                      >
                        <td className="whitespace-nowrap font-medium text-foreground tabular-nums">
                          {formatDate(row.entry_date)}
                        </td>

                        <td className="max-w-xs">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={isInc ? "bh-badge-positive shrink-0" : "bh-badge shrink-0"}>
                                {isInc ? "Income" : "Spend"}
                              </span>
                              <span className={`font-semibold truncate ${isDel ? "line-through text-muted" : "text-foreground"}`}>
                                {isInc ? row.source : row.category_path || "Uncategorized"}
                              </span>
                            </div>
                            {isInc && (row.client || row.invoice_number) && (
                              <span className="text-xs text-muted truncate">
                                {[row.client, row.invoice_number && `Inv: ${row.invoice_number}`].filter(Boolean).join(" · ")}
                              </span>
                            )}
                            {row.note && (
                              <span className="text-xs text-muted italic truncate">
                                “{row.note}”
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="whitespace-nowrap text-muted">
                          {isInc ? "Inflow" : row.payment_method || "—"}
                        </td>

                        <td className="whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`${TAX_FLAG_BADGE[row.tax_flag] ?? "bh-badge"} capitalize`}>
                              {row.tax_flag}
                            </span>
                            {row.from_emergency && (
                              <span className="bh-badge-warning">Emergency</span>
                            )}
                            {row.recurring_rule_id &&
                              (role === "customer" ? (
                                <Link
                                  href="/recurring"
                                  onClick={(e) => e.stopPropagation()}
                                  className="bh-badge-indigo hover:underline"
                                >
                                  Recurring
                                </Link>
                              ) : (
                                <span className="bh-badge-indigo">Recurring</span>
                              ))}
                            {attachmentsCount > 0 && (
                              <span className="bh-badge gap-1 tabular-nums" title={`${attachmentsCount} receipt(s)`}>
                                <PaperclipIcon />
                                {attachmentsCount}
                              </span>
                            )}
                            {isDel && (
                              <span className="bh-badge-negative">Deleted</span>
                            )}
                          </div>
                        </td>

                        <td className="text-right whitespace-nowrap tabular-nums">
                          <div className="flex flex-col items-end">
                            <span
                              className={`text-sm font-semibold tracking-tight tabular-nums ${
                                isDel
                                  ? "line-through text-muted"
                                  : isInc
                                  ? "text-positive"
                                  : "text-foreground"
                              }`}
                            >
                              {isInc ? "+" : "−"}
                              {money(row.amount_paise)}
                            </span>
                            {isInc && (row.tds_paise ?? 0) > 0 && (
                              <span className="text-[11px] text-muted tabular-nums">
                                Recv: {money(row.amount_paise - row.tds_paise!)} · TDS {money(row.tds_paise!)}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-2">
                            {row.open_notes_count > 0 && (
                              <span className="bh-badge-warning tabular-nums">
                                {row.open_notes_count} {row.open_notes_count === 1 ? "note" : "notes"}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setActiveEntry(row)}
                              className="min-h-8 px-1.5 text-xs font-semibold text-accent hover:underline cursor-pointer"
                            >
                              View →
                            </button>
                            {role === "customer" && (
                              <Link
                                href={isInc ? `${incomeBasePath}?month=${monthCode}` : `${spendingBasePath}?month=${monthCode}`}
                                className="min-h-8 inline-flex items-center px-1 text-xs text-muted hover:text-foreground"
                                title={`Open ${isInc ? "Income" : "Spending"} for ${monthCode}`}
                              >
                                Open month ↗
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

          {/* MOBILE RULED FOLIO LIST (Visible on screen < lg) */}
          <div className="lg:hidden bh-card overflow-hidden">
            <ul className="divide-y divide-hairline">
              {entries.map((row) => {
                const isInc = row.kind === "income";
                const isDel = row.deleted_at !== null;
                const monthCode = row.entry_date.slice(0, 7);
                const attachmentsCount = row.attachments_count ?? 0;

                return (
                  <li
                    key={`${row.kind}-${row.id}`}
                    onClick={() => setActiveEntry(row)}
                    className={`p-4 transition-colors hover:bg-surface-hover cursor-pointer ${
                      isDel ? "opacity-60 bg-surface-alt/50" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs mb-1">
                          <span className="text-muted text-[11px] tabular-nums">
                            {formatDate(row.entry_date)}
                          </span>
                          <span className={isInc ? "bh-badge-positive" : "bh-badge"}>
                            {isInc ? "Income" : "Spend"}
                          </span>
                          <span className={`${TAX_FLAG_BADGE[row.tax_flag] ?? "bh-badge"} capitalize`}>
                            {row.tax_flag}
                          </span>
                          {row.from_emergency && (
                            <span className="bh-badge-warning">Emergency</span>
                          )}
                          {row.recurring_rule_id && (
                            <span className="bh-badge-indigo">Recurring</span>
                          )}
                          {attachmentsCount > 0 && (
                            <span className="bh-badge gap-1 tabular-nums" title={`${attachmentsCount} receipt(s)`}>
                              <PaperclipIcon />
                              {attachmentsCount}
                            </span>
                          )}
                          {isDel && (
                            <span className="bh-badge-negative">Deleted</span>
                          )}
                        </div>

                        <p className={`font-semibold text-sm ${isDel ? "line-through text-muted" : "text-foreground"}`}>
                          {isInc ? row.source : row.category_path || "Uncategorized"}
                        </p>

                        <div className="mt-0.5 space-y-0.5 text-xs text-muted">
                          {isInc && (row.client || row.invoice_number) && (
                            <p>{[row.client, row.invoice_number && `Inv: ${row.invoice_number}`].filter(Boolean).join(" · ")}</p>
                          )}
                          {!isInc && row.payment_method && <p>Method: {row.payment_method}</p>}
                          {row.note && <p className="italic">“{row.note}”</p>}
                        </div>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <p
                          className={`text-base font-bold sm:text-lg tabular-nums ${
                            isDel ? "line-through text-muted" : isInc ? "text-positive" : "text-foreground"
                          }`}
                        >
                          {isInc ? "+" : "−"}
                          {money(row.amount_paise)}
                        </p>
                        {isInc && (row.tds_paise ?? 0) > 0 && (
                          <p className="text-[11px] text-muted tabular-nums">
                            Recv: {money(row.amount_paise - row.tds_paise!)} · TDS {money(row.tds_paise!)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div
                      className="mt-2.5 flex flex-wrap items-center justify-between border-t border-hairline/70 pt-2 text-xs gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveEntry(row)}
                          className="min-h-11 inline-flex items-center font-semibold text-accent hover:underline cursor-pointer"
                        >
                          View remarks →
                        </button>
                        {row.open_notes_count > 0 && (
                          <span className="bh-badge-warning tabular-nums">
                            {row.open_notes_count} open {row.open_notes_count === 1 ? "note" : "notes"}
                          </span>
                        )}
                      </div>

                      {role === "customer" && (
                        <Link
                          href={isInc ? `${incomeBasePath}?month=${monthCode}` : `${spendingBasePath}?month=${monthCode}`}
                          className="min-h-11 inline-flex items-center text-muted hover:text-foreground"
                        >
                          Open month ↗
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => updateQuery({ page: String(currentPage - 1) })}
            className="bh-btn-secondary min-h-11 text-xs"
          >
            ← Previous
          </button>
          <span className="text-xs text-muted tabular-nums">
            Page <span className="font-semibold text-foreground">{currentPage}</span> of{" "}
            <span className="font-semibold text-foreground">{totalPages}</span>
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => updateQuery({ page: String(currentPage + 1) })}
            className="bh-btn-secondary min-h-11 text-xs"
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
          aria-labelledby="ledger-entry-dialog-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/50 sm:items-center p-0 sm:p-4"
          onClick={(e) => e.target === e.currentTarget && setActiveEntry(null)}
        >
          <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-md sm:rounded-md border border-hairline bg-surface p-5 sm:p-6 shadow-sheet sm:shadow-dialog space-y-5 my-auto">
            <div
              className={`h-1 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 ${
                activeEntry.kind === "income" ? "bg-positive" : "bg-accent"
              }`}
            />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="ledger-entry-dialog-title" className="font-heading text-lg font-bold text-foreground">
                  {activeEntry.kind === "income" ? "Income entry" : "Spending entry"}
                </h2>
                <p className="mt-0.5 text-xs text-muted tabular-nums">
                  {formatDate(activeEntry.entry_date)} ·{" "}
                  <span title={activeEntry.id} className="text-muted">
                    Ref #{activeEntry.id.slice(0, 8)}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {role === "customer" && (
                  <Link
                    href={
                      activeEntry.kind === "income"
                        ? `${incomeBasePath}?month=${activeEntry.entry_date.slice(0, 7)}`
                        : `${spendingBasePath}?month=${activeEntry.entry_date.slice(0, 7)}`
                    }
                    onClick={() => setActiveEntry(null)}
                    className="bh-btn-secondary min-h-11 sm:min-h-9 text-xs"
                  >
                    Open month ↗
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setActiveEntry(null)}
                  aria-label="Close"
                  className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 rounded-md border border-hairline bg-surface flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Entry Details Summary — Hairline-ruled definition list */}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-hairline py-4 text-xs sm:grid-cols-3 tabular-nums">
              <div>
                <dt className="text-muted uppercase text-[11px] font-semibold tracking-wider">Amount</dt>
                <dd className={`text-sm font-bold mt-0.5 ${activeEntry.kind === "income" ? "text-positive" : "text-foreground"}`}>
                  {money(activeEntry.amount_paise)}
                </dd>
              </div>
              {activeEntry.kind === "income" && (
                <>
                  <div>
                    <dt className="text-muted uppercase text-[11px] font-semibold tracking-wider">TDS withheld</dt>
                    <dd className="text-sm font-medium text-foreground mt-0.5">
                      {money(activeEntry.tds_paise ?? 0)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted uppercase text-[11px] font-semibold tracking-wider">Net received</dt>
                    <dd className="text-sm font-bold text-positive mt-0.5">
                      {money(activeEntry.amount_paise - (activeEntry.tds_paise ?? 0))}
                    </dd>
                  </div>
                </>
              )}
              <div>
                <dt className="text-muted uppercase text-[11px] font-semibold tracking-wider">Tax flag</dt>
                <dd className="text-sm font-medium capitalize text-foreground mt-0.5">
                  {activeEntry.tax_flag}
                </dd>
              </div>
              <div>
                <dt className="text-muted uppercase text-[11px] font-semibold tracking-wider">
                  {activeEntry.kind === "income" ? "Source" : "Category"}
                </dt>
                <dd className="text-sm font-semibold text-foreground mt-0.5">
                  {activeEntry.kind === "income"
                    ? activeEntry.source
                    : activeEntry.category_path || "—"}
                </dd>
              </div>
              {activeEntry.kind === "income" && activeEntry.client && (
                <div>
                  <dt className="text-muted uppercase text-[11px] font-semibold tracking-wider">Client</dt>
                  <dd className="text-sm font-medium text-foreground mt-0.5">{activeEntry.client}</dd>
                </div>
              )}
              {activeEntry.kind === "income" && activeEntry.invoice_number && (
                <div>
                  <dt className="text-muted uppercase text-[11px] font-semibold tracking-wider">Invoice number</dt>
                  <dd className="text-sm font-medium text-foreground mt-0.5">{activeEntry.invoice_number}</dd>
                </div>
              )}
              {activeEntry.kind === "spend" && activeEntry.payment_method && (
                <div>
                  <dt className="text-muted uppercase text-[11px] font-semibold tracking-wider">Payment method</dt>
                  <dd className="text-sm font-medium text-foreground mt-0.5">{activeEntry.payment_method}</dd>
                </div>
              )}
              {activeEntry.kind === "spend" && activeEntry.from_emergency && (
                <div>
                  <dt className="text-muted uppercase text-[11px] font-semibold tracking-wider">Emergency fund</dt>
                  <dd className="text-sm font-semibold text-warning mt-0.5">Yes</dd>
                </div>
              )}
              {activeEntry.deleted_at && (
                <div className="col-span-full">
                  <dt className="text-negative font-semibold uppercase text-[11px] tracking-wider">Status</dt>
                  <dd className="text-negative text-xs mt-0.5">Soft-deleted</dd>
                </div>
              )}
              {activeEntry.note && (
                <div className="col-span-full">
                  <dt className="text-muted uppercase text-[11px] font-semibold tracking-wider">Note</dt>
                  <dd className="text-xs text-foreground mt-0.5 italic">“{activeEntry.note}”</dd>
                </div>
              )}
            </dl>

            {/* CA Notes Thread */}
            <div>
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
