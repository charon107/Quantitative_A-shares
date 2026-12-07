import ReactECharts from "echarts-for-react";
import type { DurationSample } from "../api/types";
import { useChartTheme } from "../theme/echarts";

export function DurationHistogram({
  samples,
  onPick,
  height = 360,
}: {
  samples: DurationSample[];
  onPick?: (duration: number) => void;
  height?: number;
}) {
  const { C, axisBase, baseOption, tooltipBase } = useChartTheme();
  const maxD = samples.reduce((m, s) => Math.max(m, s.duration), 0);
  const xs = Array.from({ length: maxD }, (_, i) => i + 1);
  const closed = xs.map(() => 0);
  const ongoing = xs.map(() => 0);
  for (const s of samples) {
    const idx = s.duration - 1;
    if (idx < 0) continue;
    if (s.ongoing) ongoing[idx] += 1;
    else closed[idx] += 1;
  }

  const option = baseOption({
    legend: {
      data: ["已结束", "未结束"],
      top: 0,
      textStyle: { color: C.muted, fontSize: 11 },
      itemWidth: 12,
      itemHeight: 12,
    },
    grid: { left: 48, right: 18, top: 30, bottom: 38 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, ...tooltipBase },
    xAxis: {
      type: "category",
      data: xs.map(String),
      name: "持续交易日",
      nameLocation: "middle",
      nameGap: 26,
      nameTextStyle: { color: C.muted, fontSize: 11 },
      ...axisBase,
    },
    yAxis: { type: "value", name: "样本数", nameTextStyle: { color: C.muted, fontSize: 11 }, ...axisBase },
    series: [
      {
        name: "已结束",
        type: "bar",
        stack: "t",
        data: closed,
        itemStyle: { color: `${C.up}D6`, borderColor: C.panel, borderWidth: 0.8 },
      },
      {
        name: "未结束",
        type: "bar",
        stack: "t",
        data: ongoing,
        itemStyle: { color: `${C.amber}D6`, borderColor: C.panel, borderWidth: 0.8 },
      },
    ],
  });

  return (
    <div role="img" aria-label={`MA5 大于 MA20 持续时长分布直方图，共 ${samples.length} 个样本，点击柱子查看明细`}>
      <ReactECharts
        option={option}
        style={{ height }}
        notMerge
        lazyUpdate
        onEvents={{
          click: (p: { name?: string }) => {
            if (onPick && p.name) onPick(Number(p.name));
          },
        }}
      />
    </div>
  );
}
