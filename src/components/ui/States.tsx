import type { ReactNode } from "react";

export function ErrorNotice({
  title = "The analytics service is not responding",
  message,
  hint,
}: {
  title?: string;
  message?: string;
  hint?: ReactNode;
}) {
  return (
    <div className="border border-warning/40 bg-warning/[0.04] p-5">
      <p className="flex items-center gap-2 text-[13px] font-medium text-ink">
        <span aria-hidden="true" className="inline-block h-2 w-2 bg-warning" />
        {title}
      </p>
      <p className="mt-2 max-w-[70ch] text-[13px] leading-relaxed text-muted">
        {message ??
          "Price observations could not be loaded. Start the FastAPI analytics service on port 8000, then reload this page."}
      </p>
      {hint && <div className="mt-3 text-[12px] text-muted">{hint}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  message,
  children,
}: {
  title: string;
  message: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center">
      <svg width="34" height="22" viewBox="0 0 34 22" aria-hidden="true" className="mb-4 text-line-strong">
        <path d="M1 21h32M6 17V9M13 17V4M20 17V11M27 17V6" stroke="currentColor" strokeWidth="1.2" />
      </svg>
      <p className="text-[14px] font-medium text-ink">{title}</p>
      <p className="mt-1.5 max-w-[46ch] text-[12.5px] leading-relaxed text-muted">{message}</p>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export function InlineLoading({ label = "Loading observations" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 border border-line bg-surface px-4 py-3 text-[12px] text-muted"
    >
      <span className="h-3 w-3 animate-spin border border-line-strong border-t-primary motion-reduce:animate-none" />
      {label}…
    </div>
  );
}

export function SkeletonChart({ height = 320 }: { height?: number }) {
  return (
    <div className="w-full" style={{ height }} aria-hidden="true">
      <div className="skeleton h-full w-full" />
    </div>
  );
}
