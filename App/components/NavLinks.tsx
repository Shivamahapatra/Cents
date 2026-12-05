"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOptionalEntryUi } from "@/components/EntryProvider";

interface NavLinksProps {
  basePath?: string;
  openNotesCount?: number;
  userEmail?: string;
  displayName?: string | null;
  role?: string | null;
  isOwner?: boolean;
  isDemo?: boolean;
  clientName?: string | null;
}

export function NavLinks({
  basePath = "",
  openNotesCount = 0,
  userEmail,
  displayName,
  role = "customer",
  isOwner = false,
  isDemo = false,
  clientName,
}: NavLinksProps) {
  const pathname = usePathname();
  const rootHref = basePath || "/";
  const entryUi = useOptionalEntryUi();
  const isAuditor = role === "auditor";
  const isCustomer = !isAuditor;

  const links = [
    {
      href: rootHref,
      label: isAuditor ? "Overview" : "Dashboard",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
        </svg>
      ),
    },
    {
      href: `${basePath}/ledger`,
      label: "Ledger",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
        </svg>
      ),
    },
    {
      href: `${basePath}/summary`,
      label: "FY Summary",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      ),
    },
    {
      href: `${basePath}/calendar`,
      label: "Calendar",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
    },
    {
      href: `${basePath}/notes`,
      label: isAuditor ? "Audit Notes" : "Notes",
      count: openNotesCount,
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
        </svg>
      ),
    },
    {
      href: `${basePath}/income`,
      label: "Income",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 11l5-5m0 0l5 5m-5-5v12" />
        </svg>
      ),
    },
    {
      href: `${basePath}/transactions`,
      label: "Spending",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 13l-5 5m0 0l-5-5m5 5V6" />
        </svg>
      ),
    },
    {
      href: `${basePath}/categories`,
      label: "Buckets",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
        </svg>
      ),
    },
    ...(isCustomer
      ? [
          {
            href: "/recurring",
            label: "Recurring",
            icon: (
              <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            ),
          },
        ]
      : []),
    {
      href: `${basePath}/lendings`,
      label: "Lendings",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"
          />
        </svg>
      ),
    },
    {
      href: `${basePath}/settings`,
      label: isAuditor ? "Client Settings" : "Settings",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
    },
    ...(isCustomer && isOwner && !isDemo
      ? [
          {
            href: "/friends",
            label: "Manage Friends",
            icon: (
              <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                />
              </svg>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      {/* DESKTOP SIDEBAR (Visible on lg: and up) */}
      <aside className="hidden lg:flex fixed left-0 top-0 bottom-0 w-64 xl:w-72 bg-surface-container-lowest border-r border-surface-container-highest z-40 flex-col justify-between">
        <div className="flex flex-col">
          {/* Brand Header */}
          <div className="h-16 px-6 flex items-center justify-between border-b border-surface-container-highest/60">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-surface-container border border-surface-container-highest flex items-center justify-center shadow-md">
                <span className="text-primary-soft text-base font-bold select-none leading-none">¢</span>
              </div>
              <div className="flex flex-col">
                <span className="text-base font-bold text-on-surface leading-tight tracking-tight">Cents</span>
                <span className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider">
                  {isAuditor ? "Auditor Portal" : "Private Ledger"}
                </span>
              </div>
            </div>
            {isAuditor && (
              <span className="px-2 py-0.5 rounded-full bg-surface-container border border-surface-container-highest text-secondary-emerald text-[10px] font-semibold">
                Auditor
              </span>
            )}
          </div>

          {/* Client Scope Banner in Auditor View */}
          {isAuditor && (
            <div className="px-4 pt-3 pb-1 flex flex-col gap-1.5">
              <Link
                href="/customers"
                className="flex items-center gap-1.5 text-xs text-primary-soft hover:underline font-semibold"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                <span>All Client Ledgers</span>
              </Link>
              {clientName && (
                <div className="px-3 py-1.5 rounded-xl bg-surface-container border border-surface-container-highest/60 flex items-center justify-between">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] uppercase font-semibold text-on-surface-variant">Active Client</span>
                    <span className="text-xs font-bold text-on-surface truncate">{clientName}</span>
                  </div>
                  <span className="w-2 h-2 rounded-full bg-secondary-emerald shrink-0" />
                </div>
              )}
            </div>
          )}

          {/* Nav Items */}
          <nav className="p-3 flex flex-col gap-1" aria-label="Desktop navigation">
            {links.map((item) => {
              const active = item.href === rootHref ? pathname === rootHref : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    active
                      ? "bg-primary-container text-on-primary-container shadow-[0_0_12px_rgba(37,99,235,0.35)] font-semibold"
                      : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {item.icon}
                    <span>{item.label}</span>
                  </div>
                  {item.count && item.count > 0 ? (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-alert-amber text-black">
                      {item.count}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Desktop Profile Card at bottom of sidebar */}
        <div className="p-3 m-3 rounded-xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-surface-container-high border border-surface-container-highest flex items-center justify-center text-primary-soft text-xs font-bold shrink-0">
                {displayName ? displayName.charAt(0).toUpperCase() : isAuditor ? "A" : "C"}
              </div>
              <div className="flex flex-col truncate">
                <span className="text-xs font-semibold text-on-surface truncate">
                  {displayName || (isAuditor ? "Khanak (Auditor)" : "Customer")}
                </span>
                <span className="text-[10px] text-on-surface-variant truncate">
                  {userEmail || (isAuditor ? "auditor@cents.local" : "Allowed User")}
                </span>
              </div>
            </div>
            <span className="px-1.5 py-0.5 rounded bg-surface-container text-[10px] font-semibold text-on-surface-variant uppercase shrink-0">
              {isAuditor ? "Auditor" : "Customer"}
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] text-on-surface-variant pt-1 border-t border-surface-container-highest/40">
            <Link href="/privacy" className="hover:text-on-surface transition-colors">
              Privacy
            </Link>
            {!isDemo && (
              <Link href="/change-password" className="hover:text-on-surface transition-colors">
                Password
              </Link>
            )}
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="text-red-400 hover:text-red-300 transition-colors cursor-pointer"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* MOBILE BOTTOM NAVIGATION (Visible on screen < lg) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-surface-container-lowest/90 backdrop-blur-xl border-t border-surface-container-highest pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-4px_24px_rgba(0,0,0,0.35)]"
      >
        {isCustomer ? (
          /* Customer mobile bottom navigation (with center + button) */
          <div className="relative flex items-center justify-around h-16 px-1">
            <Link
              href={rootHref}
              className={`flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] transition-colors ${
                pathname === rootHref ? "text-primary-soft font-semibold" : "text-on-surface-variant"
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span className="text-[10px] mt-0.5">Home</span>
            </Link>

            <Link
              href={`${basePath}/ledger`}
              className={`flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] transition-colors ${
                pathname.startsWith(`${basePath}/ledger`) ? "text-primary-soft font-semibold" : "text-on-surface-variant"
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <span className="text-[10px] mt-0.5">Ledger</span>
            </Link>

            {/* Center Action Button (Add Entry on Mobile) */}
            {entryUi?.canEdit && (
              <div className="flex-1 flex items-center justify-center relative">
                <button
                  type="button"
                  onClick={() => entryUi.openCreate("spend")}
                  aria-label="Add transaction"
                  className="absolute -top-5 flex items-center justify-center w-12 h-12 rounded-full bg-primary-container text-on-primary-container shadow-[0_0_16px_rgba(37,99,235,0.45)] hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                  </svg>
                </button>
              </div>
            )}

            <Link
              href={`${basePath}/categories`}
              className={`flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] transition-colors ${
                pathname.startsWith(`${basePath}/categories`) ? "text-primary-soft font-semibold" : "text-on-surface-variant"
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
              </svg>
              <span className="text-[10px] mt-0.5">Buckets</span>
            </Link>

            <Link
              href={`${basePath}/settings`}
              className={`flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] transition-colors ${
                pathname.startsWith(`${basePath}/settings`) ? "text-primary-soft font-semibold" : "text-on-surface-variant"
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              </svg>
              <span className="text-[10px] mt-0.5">Settings</span>
            </Link>
          </div>
        ) : (
          /* Auditor mobile bottom navigation (No + button, strictly auditor links) */
          <div className="flex items-center justify-around h-16 px-1">
            <Link
              href="/customers"
              className={`flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] transition-colors ${
                pathname === "/customers" ? "text-primary-soft font-semibold" : "text-on-surface-variant"
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
              <span className="text-[10px] mt-0.5">Clients</span>
            </Link>

            <Link
              href={rootHref}
              className={`flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] transition-colors ${
                pathname === rootHref ? "text-primary-soft font-semibold" : "text-on-surface-variant"
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span className="text-[10px] mt-0.5">Overview</span>
            </Link>

            <Link
              href={`${basePath}/ledger`}
              className={`flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] transition-colors ${
                pathname.startsWith(`${basePath}/ledger`) ? "text-primary-soft font-semibold" : "text-on-surface-variant"
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <span className="text-[10px] mt-0.5">Ledger</span>
            </Link>

            <Link
              href={`${basePath}/notes`}
              className={`flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] transition-colors relative ${
                pathname.startsWith(`${basePath}/notes`) ? "text-primary-soft font-semibold" : "text-on-surface-variant"
              }`}
            >
              <div className="relative">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                </svg>
                {openNotesCount > 0 && (
                  <span className="absolute -top-1 -right-2 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-alert-amber text-black">
                    {openNotesCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] mt-0.5">Notes</span>
            </Link>

            <Link
              href={`${basePath}/summary`}
              className={`flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] transition-colors ${
                pathname.startsWith(`${basePath}/summary`) ? "text-primary-soft font-semibold" : "text-on-surface-variant"
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              <span className="text-[10px] mt-0.5">Summary</span>
            </Link>
          </div>
        )}
      </nav>
    </>
  );
}
