import { memo, useEffect, useRef } from "react";
import ReactECharts from "echarts-for-react";
import type { EChartsOption, EChartsType } from "echarts";
import type { KlinePoint } from "../api/types";
import { computeRangeStats, type RangeStats } from "../lib/rangeStats";
import { useChartTheme } from "../theme/echarts";

interface Focus {
  start: string;
  end: string;
}

/** 返回 >= d 的第一个交易日（财报公布后首个可交易日）；无则 null。 */
function firstTradingDayOnOrAfter(d: string, dates: string[]): string | null {
  for (const t of dates) if (t >= d) return t;
  return null;
}

function KlineChartImpl({
  points,
  focus,
  rangeMode = false,
  onRange,
  onDisclosureClick,
  height = 460,
  pubDates = [],
}: {
  points: KlinePoint[];
  focus?: Focus | null;
  rangeMode?: boolean;
  onRange?: (stats: RangeStats | null) => void;
  onDisclosureClick?: (dates: string[]) => void;
  height?: number | string;
  /** 财报公布日（年报+季报）：在对应交易日画竖向虚线（同基本面选股）。 */
  pubDates?: string[];
}) {
  const { C, MA_COLORS, axisBase, baseOption, tooltipBase } = useChartTheme();
  const chartRef = useRef<EChartsType | null>(null);

  // 切换「区间统计」模式：开 -> 启用 lineX 框选；关 -> 清除并退出
  useEffect(() => {
    const inst = chartRef.current;
    if (!inst) return;
    if (rangeMode) {
      inst.dispatchAction({ type: "takeGlobalCursor", key: "brush", brushOption: { brushType: "lineX", brushMode: "single" } });
    } else {
      inst.dispatchAction({ type: "brush", areas: [] });
      inst.dispatchAction({ type: "takeGlobalCursor", key: "brush", brushOption: { brushType: false } });
    }
  }, [rangeMode]);

  const dates = points.map((p) => p.date);
  const pubDatesByTradingDay = new Map<string, string[]>();
  for (const disclosureDate of pubDates) {
    const tradingDay = firstTradingDayOnOrAfter(disclosureDate, dates);
    if (!tradingDay) continue;
    const disclosures = pubDatesByTradingDay.get(tradingDay) ?? [];
    if (!disclosures.includes(disclosureDate)) disclosures.push(disclosureDate);
    pubDatesByTradingDay.set(tradingDay, disclosures);
  }
  const pubMarkLines = Array.from(pubDatesByTradingDay, ([tradingDay, disclosures]) => ({
    name: disclosures.join("、"),
    xAxis: tradingDay,
    tradingDay,
    disclosureDates: disclosures,
    lineStyle: { color: C.muted, type: "dashed" as const, width: 1 },
  }));
  const candles = points.map((p) => [p.open, p.close, p.low, p.high]);
  const vols = points.map((p) => ({
    value: p.volume == null ? 0 : p.volume / 1e4,
    itemStyle: { color: (p.close ?? 0) >= (p.open ?? 0) ? `${C.up}99` : `${C.down}99` },
  }));

  const maSeries = ([5, 10, 20, 60] as const).map((w, i) => ({
    name: `MA${w}`,
    type: "line" as const,
    data: points.map((p) => p[`MA${w}` as keyof KlinePoint] as number | null),
    smooth: true,
    showSymbol: false,
    lineStyle: { color: MA_COLORS[i], width: 1.8 },
    itemStyle: { color: MA_COLORS[i] },
  }));

  let zoomStart = 60;
  let zoomEnd = 100;
  let markArea: Record<string, unknown> | undefined;
  if (focus) {
    const i0 = dates.findIndex((d) => d >= focus.start);
    let i1 = -1;
    for (let k = dates.length - 1; k >= 0; k--) {
      if (dates[k] <= focus.end) {
        i1 = k;
        break;
      }
    }
    if (i0 >= 0 && i1 >= i0) {
      const pad = Math.max(8, Math.round((i1 - i0) * 0.6));
      const lo = Math.max(0, i0 - pad);
      const hi = Math.min(dates.length - 1, i1 + pad);
      const denom = Math.max(1, dates.length - 1);
      zoomStart = (lo / denom) * 100;
      zoomEnd = (hi / denom) * 100;
      markArea = {
        silent: true,
        itemStyle: { color: C.markAreaFill },
        data: [[{ xAxis: dates[i0] }, { xAxis: dates[i1] }]],
      };
    }
  }

  const sign = (v: number | null | undefined) => (v == null || v === 0 ? C.muted : v > 0 ? C.up : C.down);
  const f2 = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(2));
  const row = (label: string, val: string, color?: string) =>
    `<div style="display:flex;justify-content:space-between;gap:22px"><span style="color:${C.muted}">${label}</span><b style="color:${color ?? C.ink};font-variant-numeric:tabular-nums">${val}</b></div>`;

  const formatKlineTooltip = (i: number, disclosures: string[] = [], showClickHint = false) => {
    const p = points[i];
    if (!p) return "";
    const pctStr = p.pctChg == null ? "—" : `${p.pctChg >= 0 ? "+" : ""}${p.pctChg.toFixed(2)}%`;
    const lines = [
      ...(disclosures.length
        ? [
            `<div style="color:${C.clay};font-weight:700;margin-bottom:5px">财报披露日：${disclosures.join("、")}</div>`,
          ]
        : []),
      `<div style="font-weight:600;margin-bottom:4px">${p.date}</div>`,
      row("涨跌幅", pctStr, sign(p.pctChg)),
      row("开", f2(p.open)),
      row("收", f2(p.close), sign(p.pctChg)),
      row("高", f2(p.high)),
      row("低", f2(p.low)),
      `<div style="border-top:1px solid ${C.line};margin:5px 0"></div>`,
      row("MA5", f2(p.MA5), MA_COLORS[0]),
      row("MA10", f2(p.MA10), MA_COLORS[1]),
      row("MA20", f2(p.MA20), MA_COLORS[2]),
      row("MA60", f2(p.MA60), MA_COLORS[3]),
      `<div style="border-top:1px solid ${C.line};margin:5px 0"></div>`,
      row("成交量", p.volume == null ? "—" : `${(p.volume / 1e4).toFixed(2)} 万手`),
    ];
    if (showClickHint) {
      lines.push(
        `<div style="border-top:1px solid ${C.line};color:${C.muted};font-size:11px;margin-top:5px;padding-top:5px">点击定位季度基本面</div>`,
      );
    }
    return lines.join("");
  };

  const tooltipFormatter = (params: { dataIndex: number }[]) => {
    const i = params?.[0]?.dataIndex ?? 0;
    const disclosures = pubDatesByTradingDay.get(points[i]?.date ?? "") ?? [];
    return formatKlineTooltip(i, disclosures);
  };

  const option: EChartsOption = baseOption({
    legend: {
      data: ["MA5", "MA10", "MA20", "MA60"],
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
    brush: {
      xAxisIndex: 0,
      brushType: "lineX",
      brushMode: "single",
      throttleType: "debounce",
      throttleDelay: 150,
      transformable: false,
      removeOnClick: true,
      brushStyle: { borderColor: C.clay, borderWidth: 1, color: C.dataZoomFill },
    },
    grid: [
      { left: 44, right: 56, top: 36, height: "62%" },
      { left: 44, right: 56, top: "74%", height: "16%" },
    ],
    xAxis: [
      { type: "category", data: dates, gridIndex: 0, ...axisBase, boundaryGap: true, axisLabel: { ...axisBase.axisLabel, show: false } },
      { type: "category", data: dates, gridIndex: 1, ...axisBase, boundaryGap: true },
    ],
    yAxis: [
      { scale: true, gridIndex: 0, position: "right", ...axisBase },
      { gridIndex: 1, position: "right", splitNumber: 2, ...axisBase, axisLabel: { ...axisBase.axisLabel } },
    ],
    dataZoom: [
      { type: "inside", xAxisIndex: [0, 1], start: zoomStart, end: zoomEnd },
      {
        type: "slider",
        xAxisIndex: [0, 1],
        start: zoomStart,
        end: zoomEnd,
        bottom: 6,
        height: 16,
        borderColor: C.line,
        fillerColor: C.dataZoomFill,
        handleStyle: { color: C.clay },
        dataBackground: { lineStyle: { color: C.line }, areaStyle: { color: C.grid } },
        textStyle: { color: C.muted, fontSize: 10 },
      },
    ],
    series: [
      {
        name: "K线",
        type: "candlestick",
        data: candles,
        xAxisIndex: 0,
        yAxisIndex: 0,
        itemStyle: {
          color: C.panel,
          color0: C.down,
          borderColor: C.up,
          borderColor0: C.down,
          borderWidth: 1.2,
        },
        ...(markArea ? { markArea } : {}),
        ...(pubMarkLines.length
          ? {
              markLine: {
                symbol: "none",
                silent: false,
                label: { show: false },
                tooltip: {
                  show: true,
                  trigger: "item",
                  formatter: (p: {
                    data?: { disclosureDates?: string[]; tradingDay?: string };
                  }) => {
                    const tradingDay = p.data?.tradingDay ?? "";
                    const dataIndex = dates.indexOf(tradingDay);
                    return formatKlineTooltip(
                      dataIndex,
                      p.data?.disclosureDates ?? [],
                      true,
                    );
                  },
                },
                data: pubMarkLines,
              },
            }
          : {}),
      },
      ...maSeries.map((s) => ({ ...s, xAxisIndex: 0, yAxisIndex: 0 })),
      { name: "成交量(万手)", type: "bar", data: vols, xAxisIndex: 1, yAxisIndex: 1 },
    ],
  });

  const handleBrushEnd = (params: { areas?: { coordRange?: number[] }[] }) => {
    if (!onRange) return;
    const area = params?.areas?.[0];
    const cr = area?.coordRange;
    if (!cr || cr.length < 2) {
      onRange(null);
      return;
    }
    onRange(computeRangeStats(points, Math.round(cr[0]), Math.round(cr[1])));
  };

  const handleClick = (params: {
    componentType?: string;
    data?: { disclosureDates?: string[] };
    name?: string;
  }) => {
    if (params.componentType !== "markLine" || !onDisclosureClick) return;
    const disclosures =
      params.data?.disclosureDates ??
      params.name?.split("、").filter(Boolean) ??
      [];
    if (disclosures.length) onDisclosureClick(disclosures);
  };

  const rangeLabel = dates.length ? `${dates[0]} 至 ${dates[dates.length - 1]}` : "暂无数据";

  return (
    <div
      role="img"
      aria-label={`前复权日线 K 线图，包含 MA5、MA10、MA20、MA60 均线与成交量，区间 ${rangeLabel}`}
      className="h-full"
    >
      <ReactECharts
        option={option}
        style={{ height }}
        notMerge
        lazyUpdate
        onChartReady={(inst: EChartsType) => {
          chartRef.current = inst;
          if (rangeMode) {
            inst.dispatchAction({ type: "takeGlobalCursor", key: "brush", brushOption: { brushType: "lineX", brushMode: "single" } });
          }
        }}
        onEvents={{ brushEnd: handleBrushEnd, click: handleClick }}
      />
    </div>
  );
}

export const KlineChart = memo(KlineChartImpl);
