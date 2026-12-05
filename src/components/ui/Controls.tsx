"use client";

export const selectClass =
  "w-full appearance-none border border-line-strong bg-surface bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2210%22%20height%3D%226%22%3E%3Cpath%20d%3D%22M1%201l4%204%204-4%22%20stroke%3D%22%2377746B%22%20fill%3D%22none%22%20stroke-width%3D%221.2%22%2F%3E%3C%2Fsvg%3E')] bg-[length:10px_6px] bg-[right_10px_center] bg-no-repeat py-2 pl-3 pr-8 text-[13px] text-ink hover:border-primary/60 focus:border-primary";

export const inputClass =
  "w-full border border-line-strong bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-muted/70 hover:border-primary/60 focus:border-primary";

export const buttonClass =
  "inline-flex items-center gap-2 border border-line-strong bg-surface px-3 py-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50";

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex divide-x divide-line-strong border border-line-strong bg-surface"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`px-3 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] transition-colors ${
              active ? "bg-primary text-paper" : "text-muted hover:bg-paper hover:text-primary"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
