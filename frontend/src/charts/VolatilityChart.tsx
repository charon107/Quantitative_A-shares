import ReactECharts from "echarts-for-react";
import type { VolatilityPoint } from "../api/types";
import { useChartTheme } from "../theme/echarts";

export function VolatilityChart({ points, height = 240 }: { points: VolatilityPoint[]; height?: number }) {
  const { C, axisBase, baseOption, tooltipBase } = useChartTheme();
  const dates = points.map((p) => p.date);
  const vals = points.map((p) => (p.value == null ? null : +(p.value * 100).toFixed(2)));

  const option = baseOption({
    grid: { left: 52, right: 18, top: 18, bottom: 28 },
    tooltip: {
      trigger: "axis",
      valueFormatter: (v: number) => (v == null ? "—" : `${v}%`),
      ...tooltipBase,
    },
    xAxis: { type: "category", data: dates, boundaryGap: false, ...axisBase },
    yAxis: { type: "value", ...axisBase, axisLabel: { ...axisBase.axisLabel, formatter: "{value}%" } },
    series: [
      {
        name: "年化波动率",
        type: "line",
        data: vals,
        smooth: true,
        showSymbol: false,
        lineStyle: { color: C.blue, width: 1.8 },
        itemStyle: { color: C.blue },
        areaStyle: {
          color: {
            type: "linear",
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: `${C.blue}22` },
              { offset: 1, color: `${C.blue}00` },
            ],
          },
        },
      },
    ],
  });

  const rangeLabel = dates.length ? `${dates[0]} 至 ${dates[dates.length - 1]}` : "暂无数据";

  return (
    <div role="img" aria-label={`20日滚动年化波动率折线图，区间 ${rangeLabel}`}>
      <ReactECharts option={option} style={{ height }} notMerge lazyUpdate />
    </div>
  );
}
