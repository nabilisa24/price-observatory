import Link from "next/link";

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      className="group inline-flex items-start gap-3"
      aria-label="The Price Observatory, home"
    >
      <svg
        width="22"
        height="26"
        viewBox="0 0 22 26"
        aria-hidden="true"
        className="mt-0.5 shrink-0"
      >
        <rect x="0" y="16" width="4" height="10" fill="var(--color-primary)" />
        <rect x="7" y="8" width="4" height="18" fill="var(--color-primary)" opacity="0.72" />
        <rect x="14" y="3" width="4" height="23" fill="var(--color-primary)" opacity="0.45" />
      </svg>
      <span className="leading-none">
        <span className="block font-serif text-[19px] leading-[1.05] tracking-[-0.01em] text-primary">
          The Price
          <br />
          Observatory
        </span>
        {!compact && (
          <span className="mt-2 block text-[9.5px] font-semibold uppercase tracking-[0.2em] text-muted">
            Malaysia · Retail prices
          </span>
        )}
      </span>
    </Link>
  );
}
