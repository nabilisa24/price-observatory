"use client";

import { useEffect, useRef, useState } from "react";
import { PriceLineChart } from "@/components/charts/PriceLineChart";
import { ChartDataTable } from "@/components/ui/ChartDataTable";
import { Segmented, selectClass } from "@/components/ui/Controls";
import { EmptyState, ErrorNotice, SkeletonChart } from "@/components/ui/States";
import { getClient } from "@/lib/api";
import { monthLabel, num, rm, shortDate, titleCase } from "@/lib/format";
import type { ForecastResponse, ItemOption } from "@/lib/types";

const HORIZONS = [
  { value: 3, label: "3 mo" },
  { value: 6, label: "6 mo" },
  { value: 12, label: "12 mo" },
];

export function ForecastWorkbench({
  options,
  states,
  initialItem,
  initial,
}: {
  options: ItemOption[];
  states: { state: string }[];
  initialItem: ItemOption;
  initial: ForecastResponse;
}) {
  const [itemCode, setItemCode] = useState(initialItem.item_code);
  const [state, setState] = useState("");
  const [horizon, setHorizon] = useState(6);
  const [data, setData] = useState<ForecastResponse>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);

  const isInitial = itemCode === initialItem.item_code && state === "" && horizon === 6;
  const view = isInitial ? initial : data;

  useEffect(() => {
    if (isInitial) return;
    const controller = new AbortController();
    const id = ++request.current;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- request lifecycle state
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ item: String(itemCode), horizon: String(horizon) });
    if (state) params.set("state", state);
    getClient<ForecastResponse>(`/forecast?${params.toString()}`, controller.signal)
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
  }, [itemCode, state, horizon, isInitial]);

  const selected = options.find((o) => o.item_code === itemCode) ?? initialItem;
  const history = view.history ?? [];
  const forecast = view.forecast ?? [];
  const historyPoints = history.map((p) => ({ label: p.label, price: p.price, n_obs: p.n_obs }));
  const forecastPoints = forecast.map((p) => ({ label: p.label, price: p.predicted_price }));
  const band = forecast.map((p) => ({ lower: p.lower_interval, upper: p.upper_interval }));

  return (
    <div>
      <div className="flex flex-col gap-4 border border-line bg-surface p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="w-full sm:max-w-[300px]">
            <label htmlFor="forecast-item" className="kicker mb-1.5 block">
              Product
            </label>
            <select
              id="forecast-item"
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
          <div className="w-full sm:max-w-[220px]">
            <label htmlFor="forecast-state" className="kicker mb-1.5 block">
              Location
            </label>
            <select
              id="forecast-state"
              value={state}
              onChange={(e) => setState(e.target.value)}
              className={selectClass}
            >
              <option value="">All Malaysia</option>
              {states.map((s) => (
                <option key={s.state} value={s.state}>
                  {s.state}
                </option>
              ))}
            </select>
          </div>
          <div>
            <p className="kicker mb-1.5">Horizon</p>
            <Segmented label="Forecast horizon" options={HORIZONS} value={horizon} onChange={setHorizon} />
          </div>
        </div>
        <p className="text-[10.5px] leading-snug text-muted">
          Estimates only — never observed prices.
        </p>
      </div>

      {error && !isInitial ? (
        <div className="mt-5">
          <ErrorNotice title="The forecast could not be generated" message={error} />
        </div>
      ) : loading && !isInitial ? (
        <div className="mt-5 border border-line bg-surface p-5">
          <SkeletonChart height={380} />
        </div>
      ) : !view.available ? (
        <div className="mt-5">
          <EmptyState
            title="Not enough history to forecast this series"
            message={view.reason ?? "At least 14 monthly observations are required before a forecast is shown."}
          />
        </div>
      ) : (
        <>
          <figure className="mt-5 border border-line bg-surface p-4 md:p-5">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-serif text-[16px]">
                {titleCase(selected.item)} · {state || "national"} observed and estimated
              </p>
              <p className="num text-[10.5px] text-muted">RM / {selected.unit}</p>
            </div>
            <div className="mb-2 flex flex-wrap items-center gap-4 text-[10.5px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-[2px] w-5 bg-primary" aria-hidden="true" /> Observed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-[2px] w-5 border-t border-dashed border-warning" aria-hidden="true" />
                  Estimate
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2 w-3 bg-warning/20" aria-hidden="true" /> 95% interval
                </span>
              </div>
            <PriceLineChart
              points={historyPoints}
              compare={forecastPoints}
              band={band}
              height={380}
              ariaLabel={`Observed monthly mean price of ${selected.item} from ${history[0]?.label} to ${history[history.length - 1]?.label}, followed by ${horizon} estimated months.`}
            />
            <figcaption className="mt-3 border-t border-line pt-2 text-[10.5px] leading-relaxed text-muted">
              Historical values are PriceCatcher monthly means. Estimates are generated by{" "}
              {view.model} on {shortDate(view.generated_at)} using data from{" "}
              {monthLabel(view.training_period!.start)} to {monthLabel(view.training_period!.end)}.
              The shaded band is ±1.96 × backtest RMSE, not a guarantee.
            </figcaption>
            <ChartDataTable
              caption="Observed and estimated monthly prices"
              columns={["Month", "Observed", "Estimate", "Lower", "Upper"]}
              rows={[
                ...history.map((p) => [p.label, p.price.toFixed(2), null, null, null]),
                ...forecast.map((p) => [
                  p.label,
                  null,
                  p.predicted_price.toFixed(2),
                  p.lower_interval.toFixed(2),
                  p.upper_interval.toFixed(2),
                ]),
              ]}
            />
          </figure>

          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="border border-line bg-surface p-5 lg:col-span-7">
              <div className="flex items-baseline justify-between gap-3 border-b border-line-strong pb-2">
                <p className="kicker">Model evaluation · chronological backtest</p>
                <p className="kicker">{view.backtest?.test_size_months} test months</p>
              </div>
              <div className="scroll-thin mt-1 overflow-x-auto">
                <table className="w-full min-w-[400px] border-collapse text-[12px]">
                  <caption className="sr-only">Backtest error metrics for candidate forecasting models</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="py-2 pr-3 text-left text-[9.5px] font-semibold uppercase tracking-[0.1em] text-muted">Model</th>
                      <th scope="col" className="px-3 py-2 text-right text-[9.5px] font-semibold uppercase tracking-[0.1em] text-muted">MAE</th>
                      <th scope="col" className="px-3 py-2 text-right text-[9.5px] font-semibold uppercase tracking-[0.1em] text-muted">RMSE</th>
                      <th scope="col" className="px-3 py-2 text-right text-[9.5px] font-semibold uppercase tracking-[0.1em] text-muted">MAPE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.backtest?.metrics.map((m) => {
                      const best = m.model === view.model;
                      return (
                        <tr key={m.model} className={`border-t border-line/70 ${best ? "bg-paper/80" : ""}`}>
                          <td className="py-2 pr-3">
                            <span className={best ? "font-medium text-ink" : "text-ink/80"}>{m.model}</span>
                            {best && (
                              <span className="ml-2 border border-primary/30 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.08em] text-primary">
                                Selected
                              </span>
                            )}
                            {!m.eligible && (
                              <span
                                className="ml-2 border border-line-strong px-1.5 py-0.5 text-[9px] uppercase tracking-[0.08em] text-muted"
                                title={m.note ?? undefined}
                              >
                                Limited history
                              </span>
                            )}
                          </td>
                          <td className="num px-3 py-2 text-right">{m.mae.toFixed(3)}</td>
                          <td className="num px-3 py-2 text-right">{m.rmse.toFixed(3)}</td>
                          <td className="num px-3 py-2 text-right">
                            {m.mape === null ? "—" : `${m.mape.toFixed(2)}%`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {view.skipped_models && view.skipped_models.length > 0 && (
                <p className="mt-2 text-[10.5px] leading-relaxed text-warning-ink">
                  Not evaluated: {view.skipped_models.map((s) => `${s.model} (${s.reason})`).join("; ")}
                </p>
              )}
              <p className="mt-3 text-[10.5px] leading-relaxed text-muted">
                Training uses all but the last {view.backtest?.test_size_months} months; those months
                are predicted in order to measure error. No random split is used. The model with the
                lowest MAE among eligible candidates is selected. Machine-learning candidates need at
                least 24 training months before they can be selected.
              </p>
            </div>

            <div className="border border-line bg-surface p-5 lg:col-span-5">
              <p className="kicker">Forecast provenance</p>
              <dl className="mt-2 space-y-2 text-[12px]">
                {[
                  ["Model", view.model ?? "—"],
                  ["Family", view.model_family ?? "—"],
                  ["Version", view.model_version ?? "—"],
                  ["Training period", `${monthLabel(view.training_period!.start)} – ${monthLabel(view.training_period!.end)}`],
                  ["Training months", num(view.training_period!.months)],
                  ["Generated", shortDate(view.generated_at)],
                  ["Horizon", `${horizon} months`],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4 border-b border-line/70 pb-1.5">
                    <dt className="text-muted">{label}</dt>
                    <dd className="text-right text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-[10.5px] leading-relaxed text-muted">{view.interval_note}</p>
              {view.library_versions && (
                <p className="num mt-2 text-[9.5px] leading-relaxed text-muted">
                  {Object.entries(view.library_versions)
                    .map(([name, version]) => `${name} ${version}`)
                    .join(" · ")}
                </p>
              )}
              <div className="mt-4 border-l-2 border-warning/60 pl-3">
                <p className="text-[10.5px] leading-relaxed text-muted">
                  {view.trend_slope_per_month !== undefined && (
                    <>
                      The fitted linear trend is{" "}
                      <span className="num text-ink">
                        {view.trend_slope_per_month >= 0 ? "+" : "−"}RM{" "}
                        {Math.abs(view.trend_slope_per_month).toFixed(3)}
                      </span>{" "}
                      per month. A trend fitted to past observations does not guarantee its
                      continuation.
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 border border-line bg-surface p-5">
            <p className="kicker">Estimates in figures</p>
            <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-3 lg:grid-cols-6">
              {forecast.map((p) => (
                <div key={p.month}>
                  <p className="text-[10.5px] text-muted">{p.label}</p>
                  <p className="num mt-0.5 text-[15px]">{rm(p.predicted_price)}</p>
                  <p className="num text-[10px] text-muted">
                    {rm(p.lower_interval)} – {rm(p.upper_interval)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
