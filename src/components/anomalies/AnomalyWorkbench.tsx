"use client";

import { useEffect, useRef, useState } from "react";
import { Segmented, selectClass } from "@/components/ui/Controls";
import { EmptyState, ErrorNotice, SkeletonChart } from "@/components/ui/States";
import { getClient } from "@/lib/api";
import { num, rm, shortDate, titleCase } from "@/lib/format";
import type { AnomalyResponse } from "@/lib/types";

type Candidate = { item_code: number; item: string; unit: string; observations: number };

const METHODS = [
  { value: "iqr", label: "IQR" },
  { value: "zscore", label: "Z-score" },
  { value: "isolation_forest", label: "Isolation Forest" },
];

const WINDOWS = [
  { value: 7, label: "7 d" },
  { value: 30, label: "30 d" },
  { value: 90, label: "90 d" },
];

export function AnomalyWorkbench({
  candidates,
  initialItem,
  initial,
}: {
  candidates: Candidate[];
  initialItem: Candidate;
  initial: AnomalyResponse;
}) {
  const [itemCode, setItemCode] = useState(initialItem.item_code);
  const [method, setMethod] = useState<"iqr" | "zscore" | "isolation_forest">("iqr");
  const [windowDays, setWindowDays] = useState(30);
  const [data, setData] = useState<AnomalyResponse>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);

  const isInitial =
    itemCode === initialItem.item_code && method === "iqr" && windowDays === 30;
  const view = isInitial ? initial : data;

  useEffect(() => {
    if (isInitial) return;
    const controller = new AbortController();
    const id = ++request.current;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- request lifecycle state
    setLoading(true);
    setError(null);
    getClient<AnomalyResponse>(
      `/anomalies?item=${itemCode}&method=${method}&window=${windowDays}`,
      controller.signal,
    )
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
  }, [itemCode, method, windowDays, isInitial]);

  const selected = candidates.find((c) => c.item_code === itemCode) ?? initialItem;

  return (
    <div>
      <div className="flex flex-col gap-4 border border-line bg-surface p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="w-full sm:max-w-[300px]">
            <label htmlFor="anomaly-item" className="kicker mb-1.5 block">
              Product
            </label>
            <select
              id="anomaly-item"
              value={itemCode}
              onChange={(e) => setItemCode(Number(e.target.value))}
              className={selectClass}
            >
              {candidates.map((option) => (
                <option key={option.item_code} value={option.item_code}>
                  {titleCase(option.item)} · {option.unit}
                </option>
              ))}
            </select>
          </div>
          <div>
            <p className="kicker mb-1.5">Detection method</p>
            <Segmented
              label="Detection method"
              options={METHODS}
              value={method}
              onChange={(value) => setMethod(value as "iqr" | "zscore" | "isolation_forest")}
            />
          </div>
          <div>
            <p className="kicker mb-1.5">Comparison window</p>
            <Segmented label="Comparison window" options={WINDOWS} value={windowDays} onChange={setWindowDays} />
          </div>
        </div>
        <p className="text-[10.5px] leading-snug text-muted">
          Statistical outliers only. Not evidence of wrongdoing.
        </p>
      </div>

      {error && !isInitial ? (
        <div className="mt-5">
          <ErrorNotice title="Anomaly detection could not run" message={error} />
        </div>
      ) : loading && !isInitial ? (
        <div className="mt-5 border border-line bg-surface p-5">
          <SkeletonChart height={280} />
        </div>
      ) : (
        <>
          <dl className="mt-5 grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4">
            {[
              { label: "Observations examined", value: num(view.observations_considered ?? 0) },
              { label: "Potential unusual observations", value: num(view.flagged_total ?? 0) },
              {
                label: "Above expected range",
                value: num(view.direction?.high ?? 0),
              },
              {
                label: "Below expected range",
                value: num(view.direction?.low ?? 0),
              },
            ].map((cell) => (
              <div key={cell.label} className="bg-surface px-4 py-4">
                <dt className="kicker">{cell.label}</dt>
                <dd className="num mt-1.5 text-[21px]">{cell.value}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-3 text-[11.5px] text-muted" aria-live="polite">
            <span className="text-ink">{titleCase(selected.item)}</span> ·{" "}
            {shortDate(view.period?.start)} to {shortDate(view.period?.end)} ·{" "}
            {view.states_covered} states ·{" "}
            {method === "iqr"
              ? "IQR outside 1.5 × the interquartile range"
              : method === "zscore"
                ? "z-score at or beyond ±3"
                : "Isolation Forest (scikit-learn, 2% contamination) outside the robust range"}
          </p>

          {!view.available || view.observations.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                title="No potential anomalies in this window"
                message={
                  view.reason ??
                  "Every observation fell inside the expected range for its product and state, or there were too few comparable observations to judge. Try a longer window or another detection method."
                }
              />
            </div>
          ) : (
            <div className="scroll-thin mt-5 overflow-x-auto border border-line bg-surface">
              <table className="w-full min-w-[900px] border-collapse text-[12.5px]">
                <caption className="sr-only">
                  Potential unusual price observations for {selected.item}
                </caption>
                <thead>
                  <tr className="border-b border-line-strong">
                    {["Date", "Premise", "District", "State", "Observed", "Expected range", "Deviation", "Context"].map(
                      (h, i) => (
                        <th
                          key={h}
                          scope="col"
                          className={`whitespace-nowrap px-4 py-2.5 text-[9.5px] font-semibold uppercase tracking-[0.11em] text-muted ${
                            i >= 4 && i <= 6 ? "text-right" : "text-left"
                          } ${i === 7 ? "text-right" : ""}`}
                        >
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {view.observations.map((o, i) => {
                    const above = o.price > o.upper_bound;
                    return (
                      <tr key={`${o.premise}-${o.date}-${i}`} className="border-b border-line/70 last:border-0 hover:bg-paper/70">
                        <td className="num whitespace-nowrap px-4 py-2 text-muted">{shortDate(o.date)}</td>
                        <td className="px-4 py-2 text-ink">{titleCase(o.premise)}</td>
                        <td className="px-4 py-2 capitalize text-muted">{o.district.toLowerCase()}</td>
                        <td className="whitespace-nowrap px-4 py-2 text-muted">{o.state}</td>
                        <td className={`num whitespace-nowrap px-4 py-2 text-right ${above ? "text-negative" : "text-positive"}`}>
                          {rm(o.price)}
                        </td>
                        <td className="num whitespace-nowrap px-4 py-2 text-right text-muted">
                          {rm(o.lower_bound)} – {rm(o.upper_bound)}
                        </td>
                        <td className="num whitespace-nowrap px-4 py-2 text-right">
                          <span className={`inline-flex items-center gap-1.5 ${above ? "text-negative" : "text-positive"}`}>
                            <span aria-hidden="true" className="text-[8px]">{above ? "▲" : "▼"}</span>
                            {o.score_label === "z-score"
                              ? `${o.score.toFixed(1)} σ`
                              : o.score_label === "Isolation Forest"
                                ? o.score.toFixed(2)
                                : `${o.score.toFixed(1)}× IQR`}
                          </span>
                          <span className="sr-only">{above ? "above" : "below"} expected range</span>
                        </td>
                        <td className="num whitespace-nowrap px-4 py-2 text-right text-muted">
                          {num(o.context_observations)} obs.
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-6 border border-warning/40 bg-warning/[0.04] p-5">
            <p className="kicker text-warning-ink">Interpretation</p>
            <p className="mt-2 max-w-[85ch] text-[12.5px] leading-relaxed text-muted">
              {view.caveat} Potential causes include data-entry error, a different package size or
              grade, a promotional price, outlet type, local supply conditions, or a genuine market
              change. Each row links to a real recorded observation; inspect its history before
              drawing a conclusion.
            </p>
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
              Source: PriceCatcher, Ministry of Domestic Trade and DOSM, via data.gov.my (CC BY 4.0).
            </p>
          </div>
        </>
      )}
    </div>
  );
}
