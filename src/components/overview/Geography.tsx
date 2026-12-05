"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MapLegend, StateChoropleth } from "@/components/charts/StateChoropleth";
import { Change } from "@/components/ui/Change";
import { selectClass } from "@/components/ui/Controls";
import { EmptyState, ErrorNotice, SkeletonChart } from "@/components/ui/States";
import { getClient } from "@/lib/api";
import { monthLabel, num, pct, rm, titleCase } from "@/lib/format";
import type { ItemOption, LocationComparison } from "@/lib/types";

export function Geography({
  options,
  initialItem,
  initial,
}: {
  options: ItemOption[];
  initialItem: ItemOption;
  initial: LocationComparison;
}) {
  const [itemCode, setItemCode] = useState(initialItem.item_code);
  const [data, setData] = useState<LocationComparison | null>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);

  const isInitial = itemCode === initialItem.item_code;
  const view = isInitial ? initial : data;

  useEffect(() => {
    if (isInitial) return;
    const controller = new AbortController();
    const id = ++request.current;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- request lifecycle state
    setLoading(true);
    setError(null);
    getClient<LocationComparison>(`/locations/compare?item=${itemCode}`, controller.signal)
      .then((res) => {
        if (id === request.current) setData(res);
      })
      .catch((err: Error) => {
        if (err.name === "AbortError") return;
        setError(err.message);
      })
      .finally(() => {
        if (id === request.current) setLoading(false);
      });
    return () => controller.abort();
  }, [itemCode, isInitial]);

  const states = view?.states ?? [];
  const national = view?.national;
  const ranked = [...states].sort(
    (a, b) => (b.difference_pct ?? 0) - (a.difference_pct ?? 0),
  );

  return (
    <div>
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full sm:max-w-[330px]">
          <label htmlFor="geo-item" className="kicker mb-1.5 block">
            Product
          </label>
          <select
            id="geo-item"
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
        {view && (
          <p className="text-[11.5px] text-muted" aria-live="polite">
            State means for <span className="text-ink">{titleCase(view.item.item)}</span> ·{" "}
            {monthLabel(view.month)} · {num(states.length)} states with observations
          </p>
        )}
      </div>

      {error && !isInitial ? (
        <ErrorNotice title="The location comparison could not be loaded" message={error} />
      ) : loading || !view ? (
        <div className="border border-line bg-surface p-5">
          <SkeletonChart height={330} />
        </div>
      ) : states.length === 0 ? (
        <EmptyState
          title="No state-level observations"
          message="This product was observed nationally but not enough records carry a usable state in the selected period."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <figure className="border border-line bg-surface p-4 md:p-5 lg:col-span-7">
            <StateChoropleth
              states={states.map((s) => ({
                state: s.state,
                avg_price: s.avg_price,
                difference_pct: s.difference_pct,
                n_obs: s.n_obs,
              }))}
              unit={view.item.unit}
              height={352}
              ariaLabel={`Map of Malaysia showing how the average observed price of ${view.item.item} in each state differs from the national average in ${monthLabel(view.month)}.`}
            />
            <div className="mt-3 border-t border-line pt-3">
              <MapLegend />
              <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
                Difference from the national mean observation
                {national ? ` (${rm(national.avg_price)})` : ""}. State means pool premises of
                different types; they do not represent every outlet in a state.
              </p>
            </div>
          </figure>

          <div className="lg:col-span-5">
            <div className="flex items-baseline justify-between border-b border-line-strong pb-2">
              <p className="kicker">State ranking</p>
              <p className="kicker">vs national</p>
            </div>
            <ul className="list-rule">
              {ranked.map((s) => {
                const magnitude = Math.min(100, Math.abs(s.difference_pct ?? 0) * 5);
                return (
                  <li key={s.state} className="relative flex items-baseline justify-between gap-3 py-[7px]">
                    <span
                      aria-hidden="true"
                      className={`absolute inset-y-[3px] left-0 ${
                        (s.difference_pct ?? 0) > 0 ? "bg-warning/[0.09]" : "bg-positive/[0.09]"
                      }`}
                      style={{ width: `${magnitude}%` }}
                    />
                    <span className="relative z-10 text-[12.5px] text-ink">{s.state}</span>
                    <span className="relative z-10 flex items-baseline gap-3">
                      <span className="num text-[11.5px] text-muted">{rm(s.avg_price)}</span>
                      <span className="w-[58px] text-right">
                        <Change value={s.difference_pct}>{pct(s.difference_pct)}</Change>
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <Link
              href={`/locations?item=${itemCode}`}
              className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-medium text-primary link-underline"
            >
              Open the full location comparison
              <span aria-hidden="true">→</span>
            </Link>
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
              Reference: national mean of {num(national?.n_obs ?? 0)} observations across{" "}
              {num(national?.n_premises ?? 0)} premises in {monthLabel(view.month)}.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
