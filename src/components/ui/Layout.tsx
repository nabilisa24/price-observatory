import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({
  kicker,
  title,
  lede,
  aside,
  children,
}: {
  kicker: string;
  title: string;
  lede?: string;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="border-b border-line pb-9 pt-10 md:pt-12">
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-8">
          <p className="kicker">{kicker}</p>
          <h1 className="mt-3 font-serif text-[clamp(2.1rem,3.6vw,3.2rem)] leading-[1.04] tracking-[-0.01em] text-ink">
            {title}
          </h1>
          {lede && (
            <p className="mt-4 max-w-[62ch] text-[15.5px] leading-[1.6] text-muted">{lede}</p>
          )}
          {children}
        </div>
        {aside && <div className="lg:col-span-4">{aside}</div>}
      </div>
    </header>
  );
}

export function SectionHeading({
  index,
  title,
  description,
  children,
}: {
  index: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-t border-line-strong pt-5 md:flex-row md:items-start md:justify-between md:gap-8">
      <div className="flex items-baseline gap-4">
        <span className="num pt-1.5 text-[10px] tracking-wider text-muted" aria-hidden="true">
          {index}
        </span>
        <div>
          <h2 className="font-serif text-[26px] leading-tight tracking-[-0.005em]">{title}</h2>
          {description && (
            <p className="mt-1.5 max-w-[68ch] text-[13.5px] leading-relaxed text-muted">{description}</p>
          )}
        </div>
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`border border-line bg-surface p-4 md:p-6 ${className}`}>{children}</div>
  );
}

export function SourceNote({ children }: { children: ReactNode }) {
  return (
    <p className="mt-3 text-[10.5px] leading-relaxed text-muted">
      <span className="mr-1.5 font-semibold uppercase tracking-[0.12em] text-muted/80">Source</span>
      {children}
    </p>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-7">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] uppercase tracking-[0.12em] text-muted">
        {items.map((item, i) => (
          <li key={`${item.label}-${i}`} className="flex items-center gap-2">
            {i > 0 && (
              <span aria-hidden="true" className="text-line-strong">
                /
              </span>
            )}
            {item.href ? (
              <Link href={item.href} className="hover:text-primary">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
