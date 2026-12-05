"use client";

import { useEffect, useState } from "react";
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

interface NavItem {
  href: string;
  label: string;
  count?: number;
  icon: React.ReactNode;
}

export function NavLinks({
  basePath = "",
  openNotesCount = 0,
  userEmail,
  displayName,
  role = "customer",
  isOwner = false,
  isDemo = false,
}: NavLinksProps) {
  const pathname = usePathname();
  const rootHref = basePath || "/";
  const entryUi = useOptionalEntryUi();
  const isAuditor = role === "auditor";
  const isCustomer = !isAuditor;
  const [openPath, setOpenPath] = useState<string | null>(null);
  const moreOpen = openPath === pathname;

  useEffect(() => {
    if (!moreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPath(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [moreOpen]);

  const isActive = (href: string) =>
    href === rootHref ? pathname === rootHref : pathname.startsWith(href);

  const ledgerGroup: NavItem[] = [
    {
      href: rootHref,
      label: isAuditor ? "Overview" : "Dashboard",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
        </svg>
      ),
    },
    {
      href: `${basePath}/ledger`,
      label: "Ledger",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
        </svg>
      ),
    },
    {
      href: `${basePath}/calendar`,
      label: "Calendar",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
    },
    {
      href: `${basePath}/summary`,
      label: "FY Summary",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      ),
    },
  ];

  const moneyGroup: NavItem[] = [
    {
      href: `${basePath}/income`,
      label: "Income",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M7 11l5-5m0 0l5 5m-5-5v12" />
        </svg>
      ),
    },
    {
      href: `${basePath}/transactions`,
      label: "Spending",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 13l-5 5m0 0l-5-5m5 5V6" />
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
                  strokeWidth={1.75}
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
            strokeWidth={1.75}
            d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"
          />
        </svg>
      ),
    },
    {
      href: `${basePath}/categories`,
      label: "Buckets",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
        </svg>
      ),
    },
  ];

  const auditAccountGroup: NavItem[] = [
    {
      href: `${basePath}/notes`,
      label: isAuditor ? "Audit Notes" : "Notes",
      count: openNotesCount,
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
        </svg>
      ),
    },
    {
      href: `${basePath}/settings`,
      label: isAuditor ? "Client Settings" : "Settings",
      icon: (
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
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
                  strokeWidth={1.75}
                  d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                />
              </svg>
            ),
          },
        ]
      : []),
  ];

  const desktopGroups = [
    { heading: "Ledger", items: ledgerGroup },
    { heading: "Money", items: moneyGroup },
    { heading: "Audit & Account", items: auditAccountGroup },
  ];

  const mobileSheetGroups = isCustomer
    ? [
        {
          heading: "More sections",
          items: [
            ledgerGroup[2], // Calendar
            ledgerGroup[3], // FY Summary
            moneyGroup[0], // Income
            moneyGroup[1], // Spending
            ...moneyGroup.slice(2, -1), // Recurring, Lendings
            auditAccountGroup[0], // Notes
            auditAccountGroup[1], // Settings
            ...auditAccountGroup.slice(2), // Manage Friends
          ],
        },
      ]
    : [
        {
          heading: "Client sections",
          items: [
            ledgerGroup[2], // Calendar
            ...moneyGroup, // Income, Spending, Lendings, Buckets
            auditAccountGroup[1], // Client Settings
          ],
        },
      ];

  const mobileTabClass = (active: boolean) =>
    `flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-11 transition-colors ${
      active ? "text-accent font-semibold" : "text-muted hover:text-foreground"
    }`;

  return (
    <>
      {/* DESKTOP SIDEBAR (Visible on lg: and up) */}
      <aside className="hidden lg:flex fixed left-0 top-0 bottom-0 w-64 xl:w-72 bg-surface border-r border-hairline z-40 flex-col">
        {/* Brand Header */}
        <div className="h-16 px-5 shrink-0 flex items-center gap-3 border-b border-hairline">
          <div className="w-8 h-8 rounded bg-surface-alt border border-hairline flex items-center justify-center">
            <span className="font-display text-accent text-base font-bold select-none leading-none">
              ₹
            </span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-display text-base font-bold text-foreground leading-tight tracking-tight">
              Cents
            </span>
            <span className="text-[10px] font-semibold text-muted uppercase tracking-wider">
              {isAuditor ? "Auditor Portal" : "Private Ledger"}
            </span>
          </div>
        </div>

        {/* Persistent Primary Action on Desktop for Customers */}
        {isCustomer && entryUi?.canEdit && (
          <div className="px-4 pt-4 pb-1 shrink-0">
            <button
              type="button"
              onClick={() => entryUi.openCreate("spend")}
              className="bh-btn-primary w-full text-xs sm:text-sm"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              <span>Record Entry</span>
            </button>
          </div>
        )}

        {/* Scrollable Grouped Nav Items */}
        <nav
          className="min-h-0 flex-1 overflow-y-auto px-3 py-3 space-y-4"
          aria-label="Desktop navigation"
        >
          {desktopGroups.map((group) => (
            <div key={group.heading} className="space-y-1">
              <p className="px-3 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                {group.heading}
              </p>
              <div className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center justify-between px-3 py-2 rounded text-sm font-medium transition-colors ${
                        active
                          ? "bg-indigo-ink text-on-indigo-ink font-semibold"
                          : "text-muted hover:bg-surface-alt hover:text-foreground"
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.count && item.count > 0 ? (
                        <span className="bh-badge-warning tabular-nums text-[11px]">
                          {item.count}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Single Home for Account Chrome in Sidebar Footer */}
        <div className="shrink-0 p-4 border-t border-hairline bg-surface-alt/50 flex flex-col gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded bg-surface border border-hairline flex items-center justify-center text-accent text-xs font-semibold shrink-0">
              {displayName ? displayName.charAt(0).toUpperCase() : isAuditor ? "A" : "C"}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-semibold text-foreground truncate">
                {displayName || (isAuditor ? "Khanak (Auditor)" : "Customer")}
              </span>
              <span className="text-[11px] text-muted truncate">
                {userEmail || (isAuditor ? "Auditor" : "Allowed User")}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-muted pt-2 border-t border-hairline">
            <Link href="/privacy" className="hover:text-foreground transition-colors">
              Privacy
            </Link>
            {isCustomer && !isDemo && (
              <Link href="/change-password" className="hover:text-foreground transition-colors">
                Password
              </Link>
            )}
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="text-muted hover:text-foreground font-medium transition-colors cursor-pointer"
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
        className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-surface border-t border-hairline pb-[env(safe-area-inset-bottom,0px)]"
      >
        {isCustomer ? (
          <div className="grid grid-cols-5 items-center h-16 px-1">
            <Link
              href={rootHref}
              aria-current={isActive(rootHref) ? "page" : undefined}
              className={mobileTabClass(isActive(rootHref))}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span className="text-[10px] mt-0.5">Home</span>
            </Link>

            <Link
              href={`${basePath}/ledger`}
              aria-current={isActive(`${basePath}/ledger`) ? "page" : undefined}
              className={mobileTabClass(isActive(`${basePath}/ledger`))}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <span className="text-[10px] mt-0.5">Ledger</span>
            </Link>

            <div className="flex items-center justify-center px-1">
              {entryUi?.canEdit ? (
                <button
                  type="button"
                  onClick={() => entryUi.openCreate("spend")}
                  aria-label="Add transaction"
                  className="w-full min-h-11 rounded-md bg-indigo-ink text-on-indigo-ink hover:bg-indigo-ink-hover flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.25} d="M12 4v16m8-8H4" />
                  </svg>
                  <span className="text-[10px] font-semibold leading-none">Add</span>
                </button>
              ) : null}
            </div>

            <Link
              href={`${basePath}/categories`}
              aria-current={isActive(`${basePath}/categories`) ? "page" : undefined}
              className={mobileTabClass(isActive(`${basePath}/categories`))}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
              </svg>
              <span className="text-[10px] mt-0.5">Buckets</span>
            </Link>

            <button
              type="button"
              onClick={() => setOpenPath((p) => (p === pathname ? null : pathname))}
              aria-expanded={moreOpen}
              aria-label="More navigation and account links"
              className={`${mobileTabClass(moreOpen)} relative cursor-pointer`}
            >
              <div className="relative">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
                {openNotesCount > 0 && (
                  <span className="bh-badge-warning absolute -top-1.5 -right-2.5 px-1 py-0 text-[9px] leading-tight">
                    {openNotesCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] mt-0.5">More</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-5 items-center h-16 px-1">
            <Link
              href={rootHref}
              aria-current={isActive(rootHref) ? "page" : undefined}
              className={mobileTabClass(isActive(rootHref))}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span className="text-[10px] mt-0.5">Overview</span>
            </Link>

            <Link
              href={`${basePath}/ledger`}
              aria-current={isActive(`${basePath}/ledger`) ? "page" : undefined}
              className={mobileTabClass(isActive(`${basePath}/ledger`))}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <span className="text-[10px] mt-0.5">Ledger</span>
            </Link>

            <Link
              href={`${basePath}/notes`}
              aria-current={isActive(`${basePath}/notes`) ? "page" : undefined}
              className={mobileTabClass(isActive(`${basePath}/notes`))}
            >
              <div className="relative">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                </svg>
                {openNotesCount > 0 && (
                  <span className="bh-badge-warning absolute -top-1 -right-2 px-1 py-0 text-[9px] leading-tight">
                    {openNotesCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] mt-0.5">Notes</span>
            </Link>

            <Link
              href={`${basePath}/summary`}
              aria-current={isActive(`${basePath}/summary`) ? "page" : undefined}
              className={mobileTabClass(isActive(`${basePath}/summary`))}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              <span className="text-[10px] mt-0.5">Summary</span>
            </Link>

            <button
              type="button"
              onClick={() => setOpenPath((p) => (p === pathname ? null : pathname))}
              aria-expanded={moreOpen}
              aria-label="More client sections and account links"
              className={`${mobileTabClass(moreOpen)} cursor-pointer`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
              <span className="text-[10px] mt-0.5">More</span>
            </button>
          </div>
        )}
      </nav>

      {/* MOBILE OVERFLOW DRAWER SHEET */}
      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-foreground/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenPath(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="bh-sheet w-full max-h-[82vh] overflow-y-auto p-4 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] space-y-4"
          >
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">
                  {displayName || (isAuditor ? "Khanak (Auditor)" : "Cents Ledger")}
                </p>
                {userEmail && <p className="text-xs text-muted truncate">{userEmail}</p>}
              </div>
              <button
                type="button"
                onClick={() => setOpenPath(null)}
                aria-label="Close menu"
                className="min-h-11 min-w-11 inline-flex items-center justify-center rounded border border-hairline bg-surface-alt text-muted hover:text-foreground cursor-pointer"
              >
                ✕
              </button>
            </div>

            {mobileSheetGroups.map((group) => (
              <div key={group.heading} className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted px-1">
                  {group.heading}
                </p>
                <div className="divide-y divide-hairline rounded-md border border-hairline bg-surface">
                  {group.items.map((item) => {
                    const active = isActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setOpenPath(null)}
                        className={`min-h-11 px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm font-medium transition-colors ${
                          active ? "bg-indigo-tint text-accent font-semibold" : "text-foreground hover:bg-surface-hover"
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          {item.icon}
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.count && item.count > 0 ? (
                          <span className="bh-badge-warning tabular-nums text-xs">
                            {item.count} open
                          </span>
                        ) : (
                          <span className="text-muted text-xs" aria-hidden="true">→</span>
                        )}
                      </Link>
                    );
                  })}
                  {isAuditor && (
                    <Link
                      href="/customers"
                      onClick={() => setOpenPath(null)}
                      className="min-h-11 px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm font-medium text-accent hover:bg-surface-hover transition-colors"
                    >
                      <span>← All Client Ledgers</span>
                    </Link>
                  )}
                </div>
              </div>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3 text-xs">
              <div className="flex items-center gap-4">
                <Link
                  href="/privacy"
                  onClick={() => setOpenPath(null)}
                  className="min-h-11 inline-flex items-center text-muted hover:text-foreground font-medium"
                >
                  Privacy
                </Link>
                {isCustomer && !isDemo && (
                  <Link
                    href="/change-password"
                    onClick={() => setOpenPath(null)}
                    className="min-h-11 inline-flex items-center text-muted hover:text-foreground font-medium"
                  >
                    Password
                  </Link>
                )}
              </div>
              <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  className="min-h-11 inline-flex items-center px-3 rounded border border-hairline text-muted hover:text-foreground hover:bg-surface-hover font-semibold cursor-pointer"
                >
                  Sign Out
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
