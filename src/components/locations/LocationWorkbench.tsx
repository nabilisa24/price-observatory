"use client";

import { useEffect, useRef, useState } from "react";
import { MapLegend, StateChoropleth } from "@/components/charts/StateChoropleth";
import { Change } from "@/components/ui/Change";
import { selectClass } from "@/components/ui/Controls";
import { ErrorNotice, SkeletonChart } from "@/components/ui/States";
import { getClient } from "@/lib/api";
import { monthLabel, num, pct, rm, titleCase } from "@/lib/format";
import type { ItemOption, LocationComparison } from "@/lib/types";

export function LocationWorkbench({
  options,
  initialItem,
  initial,
}: {
  options: ItemOption[];
  initialItem: ItemOption;
  initial: LocationComparison;
}) {
  const [itemCode, setItemCode] = useState(initialItem.item_code);
  const [month, setMonth] = useState(initial.month);
  const [data, setData] = useState<LocationComparison | null>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);

  const isInitial = itemCode === initialItem.item_code && month === initial.month;
  const view = isInitial ? initial : data;

  useEffect(() => {
    if (isInitial) return;
    const controller = new AbortController();
    const id = ++request.current;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- request lifecycle state
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ item: String(itemCode) });
    if (month) params.set("month", month);
    getClient<LocationComparison>(`/locations/compare?${params.toString()}`, controller.signal)
      .then((res) => {
        if (id !== request.current) return;
        setData(res);
        setMonth(res.month);
      })
      .catch((err: Error) => {
        if (err.name === "AbortError") return;
        setError(err.message);
      })
      .finally(() => {
        if (id === request.current) setLoading(false);
      });
    return () => controller.abort();
  }, [itemCode, month, isInitial]);

  const selected = options.find((o) => o.item_code === itemCode) ?? initialItem;
  const states = view?.states ?? [];
  const ranked = [...states].sort((a, b) => (b.difference_pct ?? 0) - (a.difference_pct ?? 0));
  const highest = ranked[0];
  const lowest = ranked[ranked.length - 1];

  return (
    <div>
      <div className="grid gap-4 border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        <div>
          <label htmlFor="compare-item" className="kicker mb-1.5 block">
            Product
          </label>
          <select
            id="compare-item"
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
          <label htmlFor="compare-month" className="kicker mb-1.5 block">
            Month
          </label>
          <select
            id="compare-month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className={selectClass}
          >
            {(view?.available_months ?? [{ month: initial.month, n_obs: 0 }]).map((m) => (
              <option key={m.month} value={m.month}>
                {monthLabel(m.month)}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2 lg:col-span-2 lg:pl-4">
          {view?.national && (
            <dl className="grid grid-cols-3 gap-3 border-t border-line pt-3 lg:border-l lg:border-t-0 lg:pl-5">
              <div>
                <dt className="kicker">National mean</dt>
                <dd className="num mt-1 text-[15px]">{rm(view.national.avg_price)}</dd>
              </div>
              <div>
                <dt className="kicker">Highest state</dt>
                <dd className="mt-1 text-[12.5px] leading-tight">
                  <span className="block truncate text-ink">{highest?.state ?? "—"}</span>
                  <Change value={highest?.difference_pct}>{pct(highest?.difference_pct)}</Change>
                </dd>
              </div>
              <div>
                <dt className="kicker">Lowest state</dt>
                <dd className="mt-1 text-[12.5px] leading-tight">
                  <span className="block truncate text-ink">{lowest?.state ?? "—"}</span>
                  <Change value={lowest?.difference_pct}>{pct(lowest?.difference_pct)}</Change>
                </dd>
              </div>
            </dl>
          )}
        </div>
      </div>

      <p className="mt-3 text-[11.5px] text-muted" aria-live="polite">
        Showing <span className="text-ink">{titleCase(selected.item)}</span>, per {selected.unit}, in{" "}
        {view ? monthLabel(view.month) : "—"} · {num(states.length)} states with usable observations
      </p>

      {error && !isInitial ? (
        <div className="mt-5">
          <ErrorNotice title="That comparison could not be loaded" message={error} />
        </div>
      ) : loading || !view ? (
        <div className="mt-5 border border-line bg-surface p-5">
          <SkeletonChart height={380} />
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-6 lg:grid-cols-12">
            <figure className="border border-line bg-surface p-4 md:p-5 lg:col-span-7">
              <StateChoropleth
                states={states.map((s) => ({
                  state: s.state,
                  avg_price: s.avg_price,
                  difference_pct: s.difference_pct,
                  n_obs: s.n_obs,
                }))}
                unit={view.item.unit}
                height={392}
                ariaLabel={`Map of state mean observed prices for ${view.item.item} relative to the national mean in ${monthLabel(view.month)}.`}
              />
              <div className="mt-3 border-t border-line pt-3">
                <MapLegend />
                <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
                  Reference: national mean of {num(view.national?.n_obs ?? 0)} observations across{" "}
                  {num(view.national?.n_premises ?? 0)} premises. A state mean pools outlets of
                  different types; the lowest observed price does not describe the whole state.
                </p>
              </div>
            </figure>

            <div className="lg:col-span-5">
              <div className="border border-line bg-surface p-5">
                <p className="kicker">How to read the difference</p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                  Percentage difference = (state mean − national mean) ÷ national mean × 100. All
                  values use the same product, unit and month. Observation counts are shown so you
                  can judge how much evidence supports each mean.
                </p>
              </div>
              <div className="mt-4 border border-line bg-surface p-5">
                <p className="kicker">Spread across states</p>
                <p className="num mt-2 text-[30px] leading-none">
                  {highest && lowest
                    ? `${(((highest.avg_price - lowest.avg_price) / lowest.avg_price) * 100).toFixed(1)}%`
                    : "—"}
                </p>
                <p className="mt-1 text-[11.5px] text-muted">
                  difference between the highest and lowest state mean
                </p>
                <dl className="mt-4 space-y-2 border-t border-line pt-3 text-[12px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">States compared</dt>
                    <dd className="num">{states.length}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Total observations</dt>
                    <dd className="num">{num(states.reduce((s, x) => s + x.n_obs, 0))}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Across premises</dt>
                    <dd className="num">{num(states.reduce((s, x) => s + x.n_premises, 0))}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>

          <div className="scroll-thin mt-6 overflow-x-auto border border-line bg-surface">
            <table className="w-full min-w-[820px] border-collapse text-[12.5px]">
              <caption className="sr-only">
                Ranked comparison of state mean observed prices against the national mean
              </caption>
              <thead>
                <tr className="border-b border-line-strong">
                  <th scope="col" className="px-4 py-2.5 text-left text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted">Rank</th>
                  <th scope="col" className="px-4 py-2.5 text-left text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted">State</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted">Mean price</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted">Lowest record</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted">Highest record</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted">vs national</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted">Obs.</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted">Premises</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((s, i) => (
                  <tr key={s.state} className="border-b border-line/70 last:border-0 hover:bg-paper/70">
                    <td className="num px-4 py-2 text-muted">{String(i + 1).padStart(2, "0")}</td>
                    <td className="px-4 py-2 text-ink">{s.state}</td>
                    <td className="num px-4 py-2 text-right text-ink">{rm(s.avg_price)}</td>
                    <td className="num px-4 py-2 text-right text-muted">{rm(s.min_price)}</td>
                    <td className="num px-4 py-2 text-right text-muted">{rm(s.max_price)}</td>
                    <td className="px-4 py-2 text-right">
                      <Change value={s.difference_pct}>{pct(s.difference_pct)}</Change>
                    </td>
                    <td className="num px-4 py-2 text-right text-muted">{num(s.n_obs)}</td>
                    <td className="num px-4 py-2 text-right text-muted">{num(s.n_premises)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
            A low observation count means a mean that is easier to shift. Where a state has fewer
            than 30 observations, treat the comparison as indicative only. State means are not
            population-weighted. Lowest and highest records are kept as published and can include
            data-entry errors; use the product page to inspect them.
          </p>
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
            Source: PriceCatcher, Ministry of Domestic Trade and DOSM, via data.gov.my (CC BY 4.0).
            State means are unweighted across premises; the lowest price in a state does not represent
            every outlet.
          </p>
        </>
      )}
    </div>
  );
}
