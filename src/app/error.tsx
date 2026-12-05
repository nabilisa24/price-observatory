"use client";

import Link from "next/link";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="px-6 pb-24 md:px-10 xl:px-14">
      <div className="max-w-[62ch] border-t border-line-strong pt-8">
        <p className="kicker text-warning-ink">Something went wrong</p>
        <h1 className="mt-3 font-serif text-[32px] leading-tight">This page could not be rendered.</h1>
        <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
          {error.message ||
            "An unexpected error interrupted the request. No data has been changed."}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={reset}
            className="bg-primary px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-paper hover:bg-primary/90"
          >
            Try again
          </button>
          <Link
            href="/"
            className="border border-line-strong bg-surface px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink hover:border-primary hover:text-primary"
          >
            Back to Overview
          </Link>
        </div>
        {error.digest && <p className="num mt-4 text-[10px] text-muted">Reference {error.digest}</p>}
      </div>
    </div>
  );
}
