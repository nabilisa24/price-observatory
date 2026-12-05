"use client";

import { useMemo, useState } from "react";
import { Change } from "@/components/ui/Change";
import { pct, rm, shortDate, titleCase } from "@/lib/format";
import type { Overview } from "@/lib/types";

type Row = Overview["latest_observations"][number];
type Key = "item" | "premise" | "state" | "price" | "date" | "change";

const COLUMNS: { key: Key; label: string; align?: "right" }[] = [
  { key: "item", label: "Product" },
  { key: "premise", label: "Premise" },
  { key: "state", label: "State" },
  { key: "price", label: "Observed price", align: "right" },
  { key: "date", label: "Date", align: "right" },
  { key: "change", label: "Change", align: "right" },
];

export function LatestObservations({ rows }: { rows: Row[] }) {
  const [sort, setSort] = useState<{ key: Key; direction: "asc" | "desc" }>({
    key: "change",
    direction: "desc",
  });

  const sorted = useMemo(() => {
    const value = (row: Row) => {
      switch (sort.key) {
        case "price":
          return row.price;
        case "change":
          return row.change_pct ?? -Infinity;
        case "date":
          return row.date;
        default:
          return row[sort.key];
      }
    };
    return [...rows].sort((a, b) => {
      const av = value(a);
      const bv = value(b);
      if (typeof av === "number" && typeof bv === "number") {
        return sort.direction === "asc" ? av - bv : bv - av;
      }
      return sort.direction === "asc"
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [rows, sort]);

  function toggle(key: Key) {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: key === "item" || key === "premise" || key === "state" ? "asc" : "desc" },
    );
  }

  return (
    <div>
      <div className="scroll-thin overflow-x-auto border border-line bg-surface">
        <table className="w-full min-w-[760px] border-collapse text-[12.5px]">
          <caption className="sr-only">
            Latest retail price observations recorded by PriceCatcher, one row per product and
            premise.
          </caption>
          <thead>
            <tr className="border-b border-line-strong bg-surface">
              {COLUMNS.map((column) => {
                const active = sort.key === column.key;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}
                    className={`whitespace-nowrap px-4 py-2.5 text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted ${
                      column.align === "right" ? "text-right" : "text-left"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggle(column.key)}
                      className={`inline-flex items-center gap-1 uppercase tracking-[0.11em] hover:text-primary ${
                        active ? "text-primary" : ""
                      }`}
                    >
                      {column.label}
                      <span aria-hidden="true" className="text-[8px]">
                        {active ? (sort.direction === "asc" ? "▲" : "▼") : "↕"}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row, i) => (
              <tr
                key={`${row.item}-${row.premise}-${i}`}
                className="border-b border-line/70 last:border-0 hover:bg-paper/70"
              >
                <td className="px-4 py-2.5">
                  <span className="block text-ink">{titleCase(row.item)}</span>
                  <span className="block text-[10.5px] text-muted">per {row.unit}</span>
                </td>
                <td className="px-4 py-2.5">
                  <span className="block text-ink/90">{titleCase(row.premise)}</span>
                  <span className="block text-[10.5px] capitalize text-muted">
                    {row.district.toLowerCase()} · {row.premise_type.toLowerCase()}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-ink/90">{row.state}</td>
                <td className="num whitespace-nowrap px-4 py-2.5 text-right text-ink">
                  {rm(row.price)}
                </td>
                <td className="num whitespace-nowrap px-4 py-2.5 text-right text-muted">
                  {shortDate(row.date)}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right">
                  {row.change_pct === null ? (
                    <span className="text-muted" title="No earlier observation to compare">
                      —
                      <span className="sr-only">No earlier observation to compare</span>
                    </span>
                  ) : (
                    <Change value={row.change_pct}>{pct(row.change_pct)}</Change>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
        One row per product and premise on the most recent observation date. Change is measured
        against the previous observation recorded for that product at that premise, not against
        last month.
      </p>
    </div>
  );
}
