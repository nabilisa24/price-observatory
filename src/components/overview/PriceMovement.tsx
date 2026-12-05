"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PriceLineChart } from "@/components/charts/PriceLineChart";
import { ChartDataTable } from "@/components/ui/ChartDataTable";
import { Change } from "@/components/ui/Change";
import { Segmented, buttonClass, selectClass } from "@/components/ui/Controls";
import { EmptyState, ErrorNotice, InlineLoading } from "@/components/ui/States";
import { getClient } from "@/lib/api";
import { num, pct, rm, titleCase } from "@/lib/format";
import type { ItemOption, TrendResponse } from "@/lib/types";

type Granularity = "monthly" | "weekly" | "daily";

const WINDOWS = [
  { value: 6, label: "6 mo" },
  { value: 12, label: "12 mo" },
  { value: 18, label: "18 mo" },
];

const GRANULARITIES = [
  { value: "monthly", label: "Monthly" },
  { value: "weekly", label: "Weekly" },
  { value: "daily", label: "Daily" },
];

export function PriceMovement({
  options,
  initialItem,
  initialPoints,
}: {
  options: ItemOption[];
  initialItem: ItemOption;
  initialPoints: TrendResponse["points"];
}) {
  const [itemCode, setItemCode] = useState(initialItem.item_code);
  const [months, setMonths] = useState(18);
  const [granularity, setGranularity] = useState<Granularity>("monthly");
  const [points, setPoints] = useState(initialPoints);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exported, setExported] = useState(false);
  const request = useRef(0);

  const selected = options.find((o) => o.item_code === itemCode) ?? initialItem;
  const isInitial =
    itemCode === initialItem.item_code && months === 18 && granularity === "monthly";
  const view = isInitial ? initialPoints : points;

  useEffect(() => {
    if (isInitial) return;
    const controller = new AbortController();
    const id = ++request.current;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- request lifecycle state
    setLoading(true);
    setError(null);
    getClient<TrendResponse>(
      `/prices/trends?item=${itemCode}&months=${months}&granularity=${granularity}`,
      controller.signal,
    )
      .then((res) => {
        if (id !== request.current) return;
        setPoints(res.points);
      })
      .catch((err: Error) => {
        if (err.name === "AbortError") return;
        setError(err.message);
      })
      .finally(() => {
        if (id === request.current) setLoading(false);
      });
    return () => controller.abort();
  }, [itemCode, months, granularity, isInitial]);

  const first = view[0];
  const last = view[view.length - 1];
  const change = first && last && first.price ? ((last.price - first.price) / first.price) * 100 : null;
  const observations = view.reduce((sum, p) => sum + (p.n_obs ?? 0), 0);
  const min = view.length ? Math.min(...view.map((p) => p.price)) : null;
  const max = view.length ? Math.max(...view.map((p) => p.price)) : null;

  function exportCsv() {
    const header = "period,label,price_rm,observations";
    const body = view
      .map((p) => `${p.period},"${p.label}",${p.price.toFixed(4)},${p.n_obs}`)
      .join("\n");
    const blob = new Blob([`${header}\n${body}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `price-observatory-${selected.item_code}-${granularity}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setExported(true);
    window.setTimeout(() => setExported(false), 3000);
  }

  return (
    <div>
      <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="w-full sm:max-w-[330px]">
            <label htmlFor="movement-item" className="kicker mb-1.5 block">
              Product
            </label>
            <select
              id="movement-item"
              value={itemCode}
              onChange={(e) => setItemCode(Number(e.target.value))}
              className={selectClass}
            >
              {options.map((option) => (
                <option key={option.item_code} value={option.item_code}>
                  {titleCase(option.item)} · {option.unit}
                </option>
              ))}
            </select>
          </div>
          <div>
            <p className="kicker mb-1.5">Window</p>
            <Segmented label="Time window" options={WINDOWS} value={months} onChange={setMonths} />
          </div>
          <div>
            <p className="kicker mb-1.5">Granularity</p>
            <Segmented
              label="Aggregation"
              options={GRANULARITIES}
              value={granularity}
              onChange={(value) => setGranularity(value as Granularity)}
            />
          </div>
        </div>
        <button type="button" className={buttonClass} onClick={exportCsv} disabled={!view.length}>
          Export CSV
        </button>
      </div>

      <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted" aria-live="polite">
        <span className="text-ink">{titleCase(selected.item)}</span>
        <span aria-hidden="true">·</span>
        <span>
          {first?.label} to {last?.label}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          {granularity === "monthly" ? "national monthly mean" : `${granularity} national mean`}
        </span>
        <span aria-hidden="true">·</span>
        <span className="num">RM / {selected.unit}</span>
        <span aria-hidden="true">·</span>
        <span className="num">{num(observations)} observations</span>
        {exported && (
          <span role="status" className="ml-1 border border-positive/40 px-2 py-0.5 text-positive">
            CSV downloaded
          </span>
        )}
      </p>

      {error && !isInitial ? (
        <ErrorNotice
          title="This series could not be loaded"
          message={error}
          hint="Change the product or window and try again."
        />
      ) : loading && !isInitial ? (
        <div className="border border-line bg-surface p-6">
          <InlineLoading label={`Loading ${titleCase(selected.item)}`} />
          <div className="skeleton mt-4 h-[300px] w-full" />
        </div>
      ) : view.length < 2 ? (
        <EmptyState
          title="Not enough observations for this selection"
          message="PriceCatcher has no comparable observations for this product in the selected window. Try a longer window or a different product."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <figure className="border border-line bg-surface p-4 md:p-5 lg:col-span-8">
            <PriceLineChart
              points={view.map((p) => ({ label: p.label, price: p.price, n_obs: p.n_obs }))}
              height={330}
              ariaLabel={`${titleCase(selected.item)} observed price, ${first.label} to ${last.label}. Latest RM ${last.price.toFixed(2)} per ${selected.unit}.`}
            />
            <figcaption className="mt-3 border-t border-line pt-2 text-[10.5px] leading-relaxed text-muted">
              Monthly and weekly values are means of premise-level observations; daily values are
              daily means. Source: PriceCatcher, data.gov.my (CC BY 4.0).
            </figcaption>
            <ChartDataTable
              caption={`${titleCase(selected.item)} price series`}
              columns={["Period", "RM", "Observations"]}
              rows={view.map((p) => [p.label, p.price.toFixed(2), num(p.n_obs)])}
            />
          </figure>

          <div className="lg:col-span-4">
            <div className="border border-line bg-surface p-5">
              <p className="kicker">At a glance</p>
              <p className="mt-2 font-serif text-[40px] leading-none">
                {rm(last.price)}
              </p>
              <p className="mt-1 text-[11.5px] text-muted">
                latest {granularity === "monthly" ? "monthly mean" : "observation"} ·{" "}
                {last.label}
              </p>
              <dl className="mt-5 space-y-2.5 border-t border-line pt-4 text-[12.5px]">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">Change over window</dt>
                  <dd>
                    <Change value={change}>{pct(change)}</Change>
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">Window low</dt>
                  <dd className="num">{rm(min)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">Window high</dt>
                  <dd className="num">{rm(max)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">Observations</dt>
                  <dd className="num">{num(observations)}</dd>
                </div>
              </dl>
              <Link
                href={`/explorer/${selected.item_code}`}
                className="mt-5 inline-flex items-center gap-1.5 text-[12px] font-medium text-primary link-underline"
              >
                Full product history
                <span aria-hidden="true">→</span>
              </Link>
            </div>
            <p className="mt-3 text-[10.5px] leading-relaxed text-muted">
              A mean observation summarises the recorded prices for one product and unit. It is not
              a price index and does not replace official CPI statistics.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
