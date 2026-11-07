"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({
  basePath = "",
  openNotesCount = 0,
}: {
  basePath?: string;
  openNotesCount?: number;
}) {
  const pathname = usePathname();
  const rootHref = basePath || "/";

  const links = [
    { href: rootHref, label: "Home" },
    { href: `${basePath}/ledger`, label: "Ledger" },
    { href: `${basePath}/summary`, label: "Summary" },
    {
      href: `${basePath}/notes`,
      label: openNotesCount > 0 ? `Notes (${openNotesCount})` : "Notes",
    },
    { href: `${basePath}/income`, label: "Income" },
    { href: `${basePath}/transactions`, label: "Spending" },
    { href: `${basePath}/categories`, label: "Buckets" },
    { href: `${basePath}/settings`, label: "Settings" },
  ];

  return (
    <nav aria-label="Main" className="border-b border-surface-border bg-surface">
      <ul className="mx-auto flex max-w-4xl gap-1 overflow-x-auto px-2">
        {links.map((l) => {
          const active = l.href === rootHref ? pathname === rootHref : pathname.startsWith(l.href);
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
