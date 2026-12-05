"use client";

import * as echarts from "echarts";
import { useEffect, useRef, useState } from "react";
import { fontStack, palette, tooltipStyle } from "./theme";

export type MapState = {
  state: string;
  avg_price: number;
  difference_pct: number | null;
  n_obs: number;
};

const PIECES = [
  { lt: -10, color: "#1e5641", label: "10% or more below" },
  { gte: -10, lt: -3, color: "#4b8064", label: "3–10% below" },
  { gte: -3, lte: 3, color: "#d5d2c4", label: "Within ±3%" },
  { gt: 3, lte: 10, color: "#d49a7b", label: "3–10% above" },
  { gt: 10, color: "#a94a38", label: "10% or more above" },
];

export function StateChoropleth({
  states,
  unit,
  height = 330,
  ariaLabel,
}: {
  states: MapState[];
  unit: string;
  height?: number;
  ariaLabel: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let chart: echarts.ECharts | null = null;
    let observer: ResizeObserver | null = null;
    let cancelled = false;

    (async () => {
      if (!echarts.getMap("malaysia")) {
        const res = await fetch("/geo/malaysia-states.geojson");
        const geo = await res.json();
        // The DOSM file names states in properties.state; ECharts matches regions by name.
        geo.features.forEach((f: { properties: Record<string, string> }) => {
          f.properties.name = f.properties.state;
        });
        echarts.registerMap("malaysia", geo);
      }
      if (cancelled || !ref.current) return;
      chart = echarts.init(ref.current, undefined, { renderer: "canvas" });
      chart.setOption({
        animationDuration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 500,
        tooltip: {
          trigger: "item",
          ...tooltipStyle(),
          formatter: (p: { name: string; value: number; data?: MapState }) => {
            const row = p.data;
            if (!row) return `<strong>${p.name}</strong><br/><span style="color:${palette.muted}">No observations</span>`;
            const diff =
              row.difference_pct === null
                ? "—"
                : `${row.difference_pct > 0 ? "+" : ""}${row.difference_pct.toFixed(1)}% vs national`;
            return `<div style="font-family:${fontStack("serif")};font-size:14px">${p.name}</div>
              <div style="font-family:${fontStack("mono")};margin-top:4px">RM ${row.avg_price.toFixed(2)} / ${unit}</div>
              <div style="color:${palette.muted};margin-top:2px">${diff} · ${row.n_obs.toLocaleString("en-MY")} observations</div>`;
          },
        },
        visualMap: {
          show: false,
          type: "piecewise",
          seriesIndex: 0,
          pieces: PIECES,
          outOfRange: { color: "#ECE8DC" },
        },
        series: [
          {
            type: "map",
            map: "malaysia",
            roam: false,
            left: "4%",
            right: "4%",
            top: 20,
            bottom: 20,
            selectedMode: false,
            itemStyle: {
              borderColor: palette.paper,
              borderWidth: 0.9,
              areaColor: "#ECE8DC",
            },
            label: { show: false },
            emphasis: {
              label: {
                show: true,
                color: palette.paper,
                fontSize: 10,
                fontFamily: fontStack("sans"),
                formatter: (p: { name: string }) => p.name.replace("W.P. ", ""),
              },
              itemStyle: {
                borderColor: palette.ink,
                borderWidth: 1.2,
              },
            },
            data: states.map((s) => ({ name: s.state, value: s.difference_pct ?? 0, ...s })),
          },
        ],
      });
      if (cancelled) return;
      setReady(true);
      observer = new ResizeObserver(() => {
        if (chart && !chart.isDisposed()) chart.resize();
      });
      observer.observe(ref.current);
    })();

    return () => {
      cancelled = true;
      observer?.disconnect();
      chart?.dispose();
    };
  }, [states, unit]);

  return (
    <div className="relative" style={{ height }}>
      <div ref={ref} role="img" aria-label={ariaLabel} data-chart="state-map" className="h-full w-full" />
      {!ready && <div className="skeleton absolute inset-0" aria-hidden="true" />}
    </div>
  );
}

export function MapLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[10.5px] text-muted">
      {PIECES.map((p) => (
        <span key={p.label} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-2 w-3 rounded-[1px]"
            style={{ backgroundColor: p.color }}
          />
          {p.label}
        </span>
      ))}
    </div>
  );
}
