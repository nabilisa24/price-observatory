import Link from "next/link";
import type { DataStatus } from "@/lib/types";
import { monthLabel, num, shortDate } from "@/lib/format";
import { NavLinks } from "./NavLinks";
import { Wordmark } from "./Wordmark";

export function Sidebar({ status }: { status: DataStatus | null }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-[252px] shrink-0 flex-col border-r border-line bg-surface lg:flex">
      <div className="border-b border-line px-6 py-7">
        <Wordmark />
      </div>

      <div className="scroll-thin flex-1 overflow-y-auto px-3 py-7">
        <NavLinks />
      </div>

      <div className="border-t border-line px-6 py-5">
        {status ? (
          <>
            <div className="flex items-center gap-2">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-positive opacity-40 motion-reduce:animate-none" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-positive" />
              </span>
              <p className="text-[11px] font-medium text-ink">Data available</p>
            </div>
            <dl className="mt-3 space-y-1.5 text-[11px] leading-snug text-muted">
              <div className="flex justify-between gap-2">
                <dt>Observations</dt>
                <dd className="num text-ink/75">{num(status.observations)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Through</dt>
                <dd className="num text-ink/75">{shortDate(status.latest_observation_date)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Complete month</dt>
                <dd className="num text-ink/75">{monthLabel(status.latest_complete_month)}</dd>
              </div>
            </dl>
            <Link
              href="/methodology"
              className="mt-3 inline-block text-[11px] text-muted underline decoration-line-strong underline-offset-2 hover:text-primary"
            >
              Source &amp; attribution
            </Link>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-warning" />
              <p className="text-[11px] font-medium text-ink">Analytics service offline</p>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-muted">
              Start the FastAPI service on port 8000 to load PriceCatcher observations.
            </p>
          </>
        )}
      </div>
    </aside>
  );
}
