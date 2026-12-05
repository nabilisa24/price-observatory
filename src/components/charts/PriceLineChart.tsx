"use client";

import * as echarts from "echarts";
import { useEffect, useRef } from "react";
import { axisLabel, fontStack, palette, tooltipStyle } from "./theme";

export type LinePoint = { label: string; price: number; n_obs?: number };

type Props = {
  points: LinePoint[];
  height?: number;
  ariaLabel: string;
  color?: string;
  showArea?: boolean;
  /** Optional dashed comparison series, e.g. a forecast. */
  compare?: { label: string; price: number }[];
  /** Optional prediction interval, aligned with `compare`. */
  band?: { lower: number; upper: number }[];
  /** Decimal places on the y axis (2 for Ringgit, 1 for indices). */
  yDigits?: number;
};

export function PriceLineChart({
  points,
  height = 320,
  ariaLabel,
  color = palette.primary,
  showArea = true,
  compare,
  band,
  yDigits = 2,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: "canvas" });
    const labels = [...points.map((p) => p.label), ...(compare?.map((p) => p.label) ?? [])];
    const series: echarts.SeriesOption[] = [
      {
        name: "Observed price",
        type: "line",
        data: [...points.map((p) => p.price), ...Array(compare?.length ?? 0).fill(null)],
        showSymbol: points.length < 40,
        symbol: "circle",
        symbolSize: 4,
        smooth: false,
        connectNulls: false,
        lineStyle: { width: 1.8, color },
        itemStyle: { color },
        areaStyle: showArea
          ? {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: "rgba(24,61,50,0.10)" },
                { offset: 1, color: "rgba(24,61,50,0.00)" },
              ]),
            }
          : undefined,
        emphasis: { focus: "series", scale: 1.4 },
      },
    ];
    if (compare?.length) {
      const lastObserved = points.length ? points[points.length - 1].price : null;
      series.push({
        name: "Estimate",
        type: "line",
        data: [...Array(Math.max(0, points.length - 1)).fill(null), lastObserved, ...compare.map((p) => p.price)],
        showSymbol: true,
        symbol: "emptyCircle",
        symbolSize: 5,
        lineStyle: { width: 1.6, type: "dashed", color: palette.warning },
        itemStyle: { color: palette.warning },
      });
    }
    if (band?.length && compare?.length) {
      series.push(
        {
          name: "Lower interval",
          type: "line",
          stack: "ci",
          data: [...Array(points.length).fill(null), ...band.map((b) => b.lower)],
          symbol: "none",
          silent: true,
          lineStyle: { opacity: 0 },
          areaStyle: { opacity: 0 },
          tooltip: { show: false },
          z: 1,
        },
        {
          name: "Prediction interval",
          type: "line",
          stack: "ci",
          data: [...Array(points.length).fill(null), ...band.map((b) => Math.max(0, b.upper - b.lower))],
          symbol: "none",
          silent: true,
          lineStyle: { opacity: 0 },
          areaStyle: { color: "rgba(193,111,74,0.14)" },
          tooltip: { show: false },
          z: 1,
        },
      );
    }

    chart.setOption({
      animationDuration:
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 550,
      animationEasing: "cubicOut",
      grid: { left: 4, right: 26, top: 14, bottom: 4, containLabel: true },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: labels,
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { ...axisLabel, fontFamily: fontStack("mono"), hideOverlap: true },
      },
      yAxis: {
        type: "value",
        scale: true,
        splitLine: { lineStyle: { color: palette.grid, type: "dashed" } },
        axisLabel: {
          ...axisLabel,
          fontFamily: fontStack("mono"),
          formatter: (value: number) => value.toFixed(yDigits),
        },
      },
      tooltip: {
        trigger: "axis",
        ...tooltipStyle(),
        axisPointer: { lineStyle: { color: palette.olive, type: "dashed" } },
        formatter: (params: unknown) => {
          const list = params as { axisValue: string; seriesName: string; value: number; marker: string }[];
          if (!list.length) return "";
          const rows = list
            .filter((p) => p.value !== null && p.value !== undefined)
            .map(
              (p) =>
                `<div style="display:flex;gap:14px;justify-content:space-between;margin-top:4px">
                   <span style="color:${palette.muted}">${p.seriesName}</span>
                   <span style="font-family:${fontStack("mono")};font-variant-numeric:tabular-nums">RM ${p.value.toFixed(2)}</span>
                 </div>`,
            )
            .join("");
          return `<div style="min-width:150px"><div style="font-family:${fontStack("serif")};font-size:14px">${list[0].axisValue}</div>${rows}</div>`;
        },
      },
      series,
    });

    const observer = new ResizeObserver(() => {
      if (!chart.isDisposed()) chart.resize();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [points, color, showArea, compare, band, yDigits]);

  return (
    <div
      ref={ref}
      role="img"
      aria-label={ariaLabel}
      style={{ height }}
      className="w-full"
    />
  );
}
