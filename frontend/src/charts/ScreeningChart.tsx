import { memo } from "react";
import ReactECharts from "echarts-for-react";
import type { EChartsOption } from "echarts";
import type { ChartLinePoint } from "../api/types";
import { useChartTheme } from "../theme/echarts";

const MA_N = 20;

function firstTradingDayOnOrAfter(d: string, dates: string[]): string | null {
  for (const t of dates) if (t >= d) return t;
  return null;
}

function lastTradingDayOnOrBefore(d: string, dates: string[]): string | null {
  for (let i = dates.length - 1; i >= 0; i--) if (dates[i] <= d) return dates[i];
  return null;
}

interface ScreeningChartProps {
  stock: ChartLinePoint[];
  index: ChartLinePoint[];
  pubDates: string[];
  nextPub: string | null;
  maN?: number;
  height?: number | string;
}

function ScreeningChartImpl({
  stock,
  index,
  pubDates,
  nextPub,
  maN = MA_N,
  height = 520,
}: ScreeningChartProps) {
  const { C, axisBase, baseOption, tooltipBase } = useChartTheme();
  const dates = stock.map((p) => p.date);

  const pubMarkLines = Array.from(
    new Set(
      pubDates
        .filter((d) => d !== nextPub)
        .map((d) => firstTradingDayOnOrAfter(d, dates))
        .filter((d): d is string => d != null),
    ),
  ).map((d) => ({ xAxis: d, lineStyle: { color: C.muted, type: "dashed" as const, width: 1 } }));

  const nextAnchor = nextPub ? lastTradingDayOnOrBefore(nextPub, dates) : null;
  const nextMarkLine = nextAnchor
    ? [
        {
          xAxis: nextAnchor,
          lineStyle: { color: C.clay, type: "dashdot" as const, width: 1.6 },
          label: { show: true, formatter: `Next\n${nextPub}`, color: C.clay, fontSize: 10, position: "insideEndTop" as const },
        },
      ]
    : [];

  const f2 = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(2));

  const stockCloseByDate = new Map(stock.map((p) => [p.date, p.close]));
  const stockMaByDate = new Map(stock.map((p) => [p.date, p.ma]));
  const indexCloseByDate = new Map(index.map((p) => [p.date, p.close]));

  const baseDate = pubDates[0] ?? dates[0] ?? null;
  const firstValidFrom = (arr: ChartLinePoint[], from: string | null) => {
    if (!from) return null;
    for (const p of arr) {
      if (p.date >= from && p.close != null) return { date: p.date, close: p.close };
    }
    return null;
  };
  const baseStock = firstValidFrom(stock, baseDate);
  const baseIndex = firstValidFrom(index, baseDate);

  const signPct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
  const retColor = (v: number) => (v >= 0 ? C.up : C.down);
  const dot = (color: string) =>
    `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px;vertical-align:middle;"></span>`;
  const row = (label: string, value: string, bold = false) =>
    `<div style="display:flex;justify-content:space-between;gap:20px;line-height:1.75;${bold ? "font-weight:700;" : ""}"><span>${label}</span><span style="font-weight:600;font-variant-numeric:tabular-nums">${value}</span></div>`;

  const tooltipFormatter = (raw: unknown): string => {
    const list = (Array.isArray(raw) ? raw : [raw]) as Array<{ axisValue?: string }>;
    const date = list.find((p) => p.axisValue)?.axisValue;
    if (!date) return "";
    const curStock = stockCloseByDate.get(date) ?? null;
    const curMa = stockMaByDate.get(date) ?? null;
    const curIndex = indexCloseByDate.get(date) ?? null;

    let html = `<div style="font-size:11px;color:${C.muted};margin-bottom:4px;">${date}</div>`;
    html += row(`${dot(C.clay)}收盘价`, f2(curStock));
    html += row(`${dot(C.blue)}MA${maN}`, f2(curMa));
    html += row(`${dot(C.amber)}上证指数`, f2(curIndex));

    if (baseStock && baseIndex && curStock != null && curIndex != null) {
      const stockRet = (curStock / baseStock.close - 1) * 100;
      const indexRet = (curIndex / baseIndex.close - 1) * 100;
      const excess = stockRet - indexRet;
      html += `<div style="border-top:1px dashed ${C.line};margin:6px 0 4px;padding-top:5px;font-size:11px;color:${C.muted};">基准 ${baseStock.date} 起</div>`;
      html += row("个股收益", `<span style="color:${retColor(stockRet)}">${signPct(stockRet)}</span>`);
      html += row("指数收益", `<span style="color:${retColor(indexRet)}">${signPct(indexRet)}</span>`);
      html += row("超额收益", `<span style="color:${retColor(excess)}">${signPct(excess)}</span>`, true);
    }
    return html;
  };

  const option: EChartsOption = baseOption({
    legend: {
      data: ["收盘价", `MA${maN}`, "上证指数"],
      top: 4,
      textStyle: { color: C.muted, fontSize: 11 },
      itemWidth: 16,
      itemHeight: 3,
    },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "cross", lineStyle: { color: C.muted, type: "dashed" } },
      ...tooltipBase,
      formatter: tooltipFormatter,
    },
    axisPointer: { link: [{ xAxisIndex: "all" }] },
    grid: [
      { left: 44, right: 56, top: 36, height: "56%" },
      { left: 44, right: 56, top: "72%", height: "18%" },
    ],
    xAxis: [
      { type: "category", data: dates, gridIndex: 0, ...axisBase, boundaryGap: false, axisLabel: { ...axisBase.axisLabel, show: false } },
      { type: "category", data: index.map((p) => p.date), gridIndex: 1, ...axisBase, boundaryGap: false },
    ],
    yAxis: [
      { scale: true, gridIndex: 0, position: "right", name: "收盘价", nameTextStyle: { color: C.muted, fontSize: 11 }, ...axisBase },
      { scale: true, gridIndex: 1, position: "right", name: "上证", nameTextStyle: { color: C.muted, fontSize: 11 }, ...axisBase },
    ],
    dataZoom: [
      { type: "inside", xAxisIndex: [0, 1], start: 0, end: 100 },
      {
        type: "slider",
        xAxisIndex: [0, 1],
        start: 0,
        end: 100,
        bottom: 4,
        height: 16,
        borderColor: C.line,
        fillerColor: C.dataZoomFill,
        handleStyle: { color: C.clay },
        textStyle: { color: C.muted, fontSize: 10 },
      },
    ],
    series: [
      {
        name: "收盘价",
        type: "line",
        data: stock.map((p) => p.close),
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        lineStyle: { color: C.clay, width: 1.6 },
        itemStyle: { color: C.clay },
        markLine:
          pubMarkLines.length || nextMarkLine.length
            ? { symbol: "none", silent: true, data: [...pubMarkLines, ...nextMarkLine] }
            : undefined,
      },
      {
        name: `MA${maN}`,
        type: "line",
        data: stock.map((p) => p.ma),
        xAxisIndex: 0,
        yAxisIndex: 0,
        smooth: true,
        showSymbol: false,
        lineStyle: { color: C.blue, width: 1.4, type: "dashed" },
        itemStyle: { color: C.blue },
      },
      {
        name: "上证指数",
        type: "line",
        data: index.map((p) => p.close),
        xAxisIndex: 1,
        yAxisIndex: 1,
        showSymbol: false,
        lineStyle: { color: C.amber, width: 1.4 },
        itemStyle: { color: C.amber },
      },
    ],
  });

  const rangeLabel = dates.length ? `${dates[0]} 至 ${dates[dates.length - 1]}` : "暂无数据";

  return (
    <div role="img" aria-label={`选股回测股价图与上证指数对照，区间 ${rangeLabel}`}>
      <ReactECharts option={option} style={{ height }} notMerge lazyUpdate />
    </div>
  );
}

export const ScreeningChart = memo(ScreeningChartImpl);
