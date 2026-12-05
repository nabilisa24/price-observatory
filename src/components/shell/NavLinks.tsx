"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_GROUPS } from "@/lib/nav";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className="space-y-9">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="kicker mb-3 px-3">{group.label}</p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={item.hint}
                    className={`group relative flex items-baseline gap-3 px-3 py-[9px] text-[13.5px] leading-snug transition-colors ${
                      active
                        ? "bg-paper font-medium text-primary"
                        : "text-ink/80 hover:bg-paper/60 hover:text-primary"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`num text-[9.5px] tracking-wider ${
                        active ? "text-primary/55" : "text-muted/55"
                      }`}
                    >
                      {item.index}
                    </span>
                    <span>{item.label}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-[6px] -left-px w-[2px] bg-primary"
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
