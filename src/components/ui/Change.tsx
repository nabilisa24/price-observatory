import type { ReactNode } from "react";

export function Change({
  value,
  children,
  showGlyph = true,
  className = "",
}: {
  value: number | null | undefined;
  children?: ReactNode;
  showGlyph?: boolean;
  className?: string;
}) {
  const known = value !== null && value !== undefined && !Number.isNaN(value);
  const flat = !known || Math.abs(value) < 0.05;
  const up = known && value > 0;
  const tone = flat ? "text-muted" : up ? "text-negative" : "text-positive";
  const glyph = flat ? "■" : up ? "▲" : "▼";

  return (
    <span className={`num inline-flex items-baseline gap-1.5 tabular-nums ${tone} ${className}`}>
      {showGlyph && (
        <span aria-hidden="true" className="text-[8px] leading-none">
          {glyph}
        </span>
      )}
      <span>{children}</span>
      <span className="sr-only">{flat ? "unchanged" : up ? "increase" : "decrease"}</span>
    </span>
  );
}

export function Tag({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "warning" | "positive" | "negative" }) {
  const tones = {
    neutral: "border-line-strong text-muted",
    warning: "border-warning/50 text-warning-ink",
    positive: "border-positive/40 text-positive",
    negative: "border-negative/40 text-negative",
  };
  return (
    <span
      className={`inline-flex items-center border px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.1em] ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
