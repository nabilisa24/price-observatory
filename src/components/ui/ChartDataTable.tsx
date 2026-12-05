/** Accessible data table alternative for every chart (PRD s.12 accessibility). */
export function ChartDataTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: string[];
  rows: (string | number | null)[][];
}) {
  return (
    <details className="group mt-2 border-t border-line pt-2">
      <summary className="cursor-pointer list-none text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted hover:text-primary">
        <span className="inline-block transition-transform group-open:rotate-90" aria-hidden="true">
          ›
        </span>{" "}
        View data table
      </summary>
      <div className="scroll-thin mt-3 max-h-72 overflow-auto border border-line">
        <table className="w-full border-collapse text-[11.5px]">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-surface">
            <tr>
              {columns.map((c) => (
                <th
                  key={c}
                  scope="col"
                  className="whitespace-nowrap border-b border-line px-3 py-2 text-left text-[9.5px] font-semibold uppercase tracking-[0.1em] text-muted"
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="odd:bg-paper/40">
                {row.map((cell, j) => (
                  <td
                    key={j}
                    className={`border-b border-line/70 px-3 py-1.5 ${
                      j === 0 ? "text-ink" : "num text-right text-ink/85"
                    }`}
                  >
                    {cell ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
