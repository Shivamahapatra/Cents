"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ openNotesCount = 0 }: { openNotesCount?: number }) {
  const pathname = usePathname();

  const links = [
    { href: "/", label: "Home" },
    { href: "/ledger", label: "Ledger" },
    { href: "/summary", label: "Summary" },
    {
      href: "/notes",
      label: openNotesCount > 0 ? `Notes (${openNotesCount})` : "Notes",
    },
    { href: "/income", label: "Income" },
    { href: "/transactions", label: "Spending" },
    { href: "/categories", label: "Buckets" },
    { href: "/settings", label: "Settings" },
  ];

  return (
    <nav aria-label="Main" className="border-b border-surface-border bg-surface">
      <ul className="mx-auto flex max-w-4xl gap-1 overflow-x-auto px-2">
        {links.map((l) => {
          const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active
                    ? "border-accent text-foreground"
                    : "border-transparent text-foreground-muted hover:text-foreground"
                }`}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
