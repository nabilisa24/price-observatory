import Link from "next/link";
import { shortDate } from "@/lib/format";
import type { DataStatus } from "@/lib/types";

export function TopBar({ status }: { status: DataStatus | null }) {
  return (
    <div className="hidden items-center justify-between border-b border-line px-10 py-2.5 text-[10.5px] uppercase tracking-[0.14em] text-muted lg:flex xl:px-14">
      <p>Malaysia · daily retail price observations</p>
      <div className="flex items-center gap-6">
        <p className="normal-case tracking-normal">
          {status?.latest_observation_date
            ? `Latest observation ${shortDate(status.latest_observation_date)}`
            : "Dataset not connected"}
        </p>
        <span aria-hidden="true" className="h-3 w-px bg-line" />
        <p className="normal-case tracking-normal">PriceCatcher · CC BY 4.0</p>
        <span aria-hidden="true" className="h-3 w-px bg-line" />
        <Link href="/methodology" className="hover:text-primary">
          Source
        </Link>
      </div>
    </div>
  );
}
