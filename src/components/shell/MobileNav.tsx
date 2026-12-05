"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DataStatus } from "@/lib/types";
import { num, shortDate } from "@/lib/format";
import { NavLinks } from "./NavLinks";
import { Wordmark } from "./Wordmark";

export function MobileNav({ status }: { status: DataStatus | null }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur-sm lg:hidden">
      <div className="flex items-center justify-between px-5 py-3.5">
        <Wordmark compact />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="mobile-navigation"
          className="flex items-center gap-2 border border-line-strong bg-surface px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink hover:border-primary hover:text-primary"
        >
          <svg width="14" height="10" viewBox="0 0 14 10" aria-hidden="true">
            <path d="M0 1h14M0 5h14M0 9h14" stroke="currentColor" strokeWidth="1.4" />
          </svg>
          Menu
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-ink/35"
          />
          <div
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            className="rise-in absolute inset-y-0 left-0 flex w-[86%] max-w-[320px] flex-col border-r border-line bg-surface"
          >
            <div className="flex items-start justify-between border-b border-line px-5 py-5">
              <Wordmark />
              <button
                type="button"
                onClick={() => setOpen(false)}
                autoFocus
                className="border border-line-strong px-2.5 py-1.5 text-[11px] uppercase tracking-wider text-muted hover:border-primary hover:text-primary"
              >
                Close
              </button>
            </div>
            <div className="scroll-thin flex-1 overflow-y-auto px-3 py-6">
              <NavLinks onNavigate={() => setOpen(false)} />
            </div>
            <div className="border-t border-line px-5 py-4 text-[11px] leading-snug text-muted">
              {status ? (
                <>
                  <p className="text-ink">
                    {num(status.observations)} observations · through{" "}
                    {shortDate(status.latest_observation_date)}
                  </p>                  <Link href="/methodology" className="mt-1 inline-block underline underline-offset-2">
                    Source &amp; attribution
                  </Link>
                </>
              ) : (
                <p className="text-ink">Analytics service offline — start FastAPI on port 8000.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
