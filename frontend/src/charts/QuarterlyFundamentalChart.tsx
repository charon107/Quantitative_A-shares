import { memo, useEffect, useRef } from "react";
import ReactECharts from "echarts-for-react";
import type { EChartsOption, EChartsType } from "echarts";
import type { QuarterlyFundamentalPoint } from "../api/types";
import { useChartTheme } from "../theme/echarts";

export type FundamentalMode = "cum" | "single";

interface QuarterlyFundamentalChartProps {
  points: QuarterlyFundamentalPoint[];
  mode: FundamentalMode;
  focus?: { dates: string[]; requestId: number } | null;
  height?: number | string;
}

const DEFAULT_QUARTERS = 20;
const RATIO_SERIES = new Set(["ROE", "净利率", "毛利率"]);

interface TooltipParam {
  dataIndex?: number;
  marker?: string;
  seriesName?: string;
  value?: unknown;
}

const fmtRatio = (v: unknown) => (typeof v === "number" ? `${v.toFixed(2)}%` : "—");
const fmtYi = (v: unknown) => (typeof v === "number" ? `${v.toFixed(2)} 亿` : "—");
const reportPeriod = (p: QuarterlyFundamentalPoint) =>
  `${p.year}Q${p.quarter}${p.source === "express" ? "·快报" : ""}`;
const disclosureDate = (p: QuarterlyFundamentalPoint) => p.ann_date ?? "披露日未知";

function QuarterlyFundamentalChartImpl({
  points,
  mode,
  focus,
  height = 560,
}: QuarterlyFundamentalChartProps) {
  const { C, axisBase, baseOption, tooltipBase } = useChartTheme();
  const chartRef = useRef<EChartsType | null>(null);
  const labels = points.map(disclosureDate);
  const single = mode === "single";
  let focusIndex = -1;
  if (focus) {
    for (let i = points.length - 1; i >= 0; i -= 1) {
      const announcementDate = points[i].ann_date;
      if (announcementDate && focus.dates.includes(announcementDate)) {
        focusIndex = i;
        break;
      }
    }
  }

  const pct = (v: number | null) => (v == null ? null : v * 100);
  const yi = (v: number | null) => (v == null ? null : v / 1e8);

  const roe = points.map((p) => pct(single ? p.q_roe : p.roe));
  const margin = points.map((p) => pct(single ? p.q_netprofit_margin : p.netprofit_margin));
  const gross = points.map((p) => pct(single ? p.q_gsprofit_margin : p.grossprofit_margin));
  const revenue = points.map((p) => yi(single ? p.q_revenue : p.revenue));
  const netProfit = points.map((p) => yi(single ? p.q_net_profit : p.net_profit));
  const cfo = points.map((p) => yi(single ? p.q_cfo : p.cfo));
  const totalAssets = points.map((p) => yi(p.total_assets));
  const totalLiab = points.map((p) => yi(p.total_liab));
  const totalDebt = points.map((p) => yi(p.total_debt));

  const visibleCount = Math.min(DEFAULT_QUARTERS, labels.length);
  const maxStartIndex = Math.max(0, labels.length - visibleCount);
  const startIndex =
    focusIndex >= 0
      ? Math.max(0, Math.min(focusIndex - Math.floor(visibleCount * 0.65), maxStartIndex))
      : maxStartIndex;
  const endIndex = Math.min(labels.length - 1, startIndex + visibleCount - 1);
  const zoomDenominator = Math.max(labels.length - 1, 1);
  const zoomStart = (startIndex / zoomDenominator) * 100;
  const zoomEnd = labels.length ? (endIndex / zoomDenominator) * 100 : 100;

  const xAxis = (gridIndex: number, showLabel: boolean) => ({
    type: "category" as const,
    data: labels,
    gridIndex,
    ...axisBase,
    boundaryGap: true,
    axisLabel: { ...axisBase.axisLabel, show: showLabel },
  });

  const line = (
    name: string,
    data: (number | null)[],
    color: string,
    axisIndex: number,
    dashed = false,
  ) => ({
    name,
    type: "line" as const,
    data,
    xAxisIndex: axisIndex,
    yAxisIndex: axisIndex,
    connectNulls: false,
    showSymbol: false,
    lineStyle: { color, width: 1.6, type: dashed ? ("dashed" as const) : ("solid" as const) },
    itemStyle: { color },
  });

  const bar = (name: string, data: (number | null)[], color: string, axisIndex: number) => ({
    name,
    type: "bar" as const,
    data,
    xAxisIndex: axisIndex,
    yAxisIndex: axisIndex,
    itemStyle: { color },
    barMaxWidth: 14,
  });

  const option: EChartsOption = baseOption({
    legend: {
      data: ["ROE", "净利率", "毛利率", "营收", "净利润", "经营现金流", "总资产", "总负债", "总债务"],
      top: 4,
      textStyle: { color: C.muted, fontSize: 11 },
      itemWidth: 16,
      itemHeight: 3,
    },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      ...tooltipBase,
      formatter: (params: unknown) => {
        const arr = (Array.isArray(params) ? params : [params]) as TooltipParam[];
        const point = points[arr[0]?.dataIndex ?? -1];
        const head = point ? `<div style="font-weight:600;margin-bottom:4px">${disclosureDate(point)} · ${reportPeriod(point)}</div>` : "";
        const lines = arr.map((p) => {
          const fmt = RATIO_SERIES.has(p.seriesName ?? "") ? fmtRatio : fmtYi;
          return `${p.marker ?? ""}${p.seriesName}: <b>${fmt(p.value)}</b>`;
        });
        return [head, ...lines].join("<br/>");
      },
    },
    axisPointer: { link: [{ xAxisIndex: "all" }] },
    grid: [
      { left: 18, right: 64, top: 34, height: "22%" },
      { left: 18, right: 64, top: "38%", height: "22%" },
      { left: 18, right: 64, top: "68%", height: "20%" },
    ],
    xAxis: [xAxis(0, false), xAxis(1, false), xAxis(2, true)],
    yAxis: [
      { scale: true, gridIndex: 0, position: "right", name: "%", nameTextStyle: { color: C.muted, fontSize: 11 }, ...axisBase },
      { scale: true, gridIndex: 1, position: "right", name: "亿元", nameTextStyle: { color: C.muted, fontSize: 11 }, ...axisBase },
      { scale: true, gridIndex: 2, position: "right", name: "亿元", nameTextStyle: { color: C.muted, fontSize: 11 }, ...axisBase },
    ],
    dataZoom: [
      { type: "inside", xAxisIndex: [0, 1, 2], start: zoomStart, end: zoomEnd },
      {
        type: "slider",
        xAxisIndex: [0, 1, 2],
        start: zoomStart,
        end: zoomEnd,
        bottom: 4,
        height: 16,
        borderColor: C.line,
        fillerColor: C.dataZoomFill,
        handleStyle: { color: C.clay },
        textStyle: { color: C.muted, fontSize: 10 },
      },
    ],
    series: [
      line("ROE", roe, C.clay, 0),
      line("净利率", margin, C.blue, 0),
      line("毛利率", gross, C.amber, 0, true),
      bar("营收", revenue, C.blue, 1),
      bar("净利润", netProfit, C.clay, 1),
      bar("经营现金流", cfo, C.amber, 1),
      line("总资产", totalAssets, C.amber, 2),
      line("总负债", totalLiab, C.muted, 2),
      line("总债务", totalDebt, C.up, 2),
    ],
  });

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !focus || focusIndex < 0) return;

    const timers: number[] = [];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seriesBatch = Array.from({ length: 9 }, (_, seriesIndex) => ({
      seriesIndex,
      dataIndex: focusIndex,
    }));

    const highlight = () => {
      chart.dispatchAction({ type: "highlight", batch: seriesBatch });
      chart.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: focusIndex });
    };
    const clearHighlight = () => {
      chart.dispatchAction({ type: "downplay", batch: seriesBatch });
      chart.dispatchAction({ type: "hideTip" });
    };

    chart.dispatchAction({ type: "dataZoom", dataZoomIndex: 0, start: zoomStart, end: zoomEnd });
    chart.dispatchAction({ type: "dataZoom", dataZoomIndex: 1, start: zoomStart, end: zoomEnd });

    if (reducedMotion) {
      timers.push(window.setTimeout(highlight, 80));
      timers.push(window.setTimeout(clearHighlight, 1200));
    } else {
      timers.push(window.setTimeout(highlight, 750));
      timers.push(window.setTimeout(clearHighlight, 1400));
      timers.push(window.setTimeout(highlight, 1850));
      timers.push(window.setTimeout(clearHighlight, 2500));
    }

    return () => {
      timers.forEach(window.clearTimeout);
      clearHighlight();
    };
  }, [focus?.requestId, focusIndex, zoomEnd, zoomStart]);

  return (
    <div role="img" aria-label={`季度基本面三联图（${single ? "单季" : "累计"}口径），包含盈利比率、利润现金流与资产负债`}>
      <ReactECharts
        option={option}
        style={{ height }}
        notMerge
        lazyUpdate
        onChartReady={(chart: EChartsType) => {
          chartRef.current = chart;
        }}
      />
    </div>
  );
}

export const QuarterlyFundamentalChart = memo(QuarterlyFundamentalChartImpl);
