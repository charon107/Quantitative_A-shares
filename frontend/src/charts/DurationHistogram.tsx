import { useEffect, useRef } from "react";
import ReactECharts from "echarts-for-react";
import type { ECharts } from "echarts";
import type { DurationBucket } from "../api/types";
import { useChartTheme } from "../theme/echarts";

export function DurationHistogram({
  buckets,
  selectedDuration,
  onPick,
  height = 360,
}: {
  buckets: DurationBucket[];
  selectedDuration?: number | null;
  onPick?: (duration: number) => void;
  height?: number;
}) {
  const { C, axisBase, baseOption, tooltipBase } = useChartTheme();
  const chartRef = useRef<ECharts | null>(null);
  const bucketsRef = useRef(buckets);
  const onPickRef = useRef(onPick);
  bucketsRef.current = buckets;
  onPickRef.current = onPick;

  const xs = buckets.map((b) => String(b.duration));
  const closed = buckets.map((b) => b.closed);
  const ongoing = buckets.map((b) => b.ongoing);
  const totalSamples = buckets.reduce((acc, b) => acc + b.closed + b.ongoing, 0);

  // 监听 ZRender 整列点击：点击坐标系内任意高度（含右侧尾部极矮柱子上方的空白区域）均可选中对应天数
  const bindZr = (chart: ECharts) => {
    chartRef.current = chart;
    const zr = chart.getZr();
    zr.off("click");
    zr.off("mousemove");

    zr.on("click", (params: { offsetX: number; offsetY: number }) => {
      const pick = onPickRef.current;
      const list = bucketsRef.current;
      if (!pick || list.length === 0) return;
      const pt = [params.offsetX, params.offsetY];
      if (!chart.containPixel("grid", pt)) return;
      const coord = chart.convertFromPixel({ seriesIndex: 0 }, pt) as number[] | undefined;
      if (!coord || !Number.isFinite(coord[0])) return;
      const idx = Math.round(coord[0]);
      if (idx >= 0 && idx < list.length) {
        pick(list[idx].duration);
      }
    });

    zr.on("mousemove", (params: { offsetX: number; offsetY: number }) => {
      const pt = [params.offsetX, params.offsetY];
      zr.setCursorStyle(chart.containPixel("grid", pt) ? "pointer" : "default");
    });
  };

  useEffect(() => {
    return () => {
      const chart = chartRef.current;
      if (chart && !chart.isDisposed()) {
        const zr = chart.getZr();
        zr.off("click");
        zr.off("mousemove");
      }
    };
  }, []);

  const selectedIdx =
    selectedDuration != null ? buckets.findIndex((b) => b.duration === selectedDuration) : -1;

  const option = baseOption({
    legend: {
      data: ["已结束", "未结束"],
      top: 0,
      textStyle: { color: C.muted, fontSize: 11 },
      itemWidth: 12,
      itemHeight: 12,
    },
    grid: { left: 48, right: 18, top: 30, bottom: 38 },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      ...tooltipBase,
      formatter: (params: Array<{ axisValue?: string; seriesName?: string; value?: number; marker?: string }>) => {
        if (!Array.isArray(params) || params.length === 0) return "";
        const day = params[0].axisValue ?? "";
        const total = params.reduce((s, p) => s + (Number(p.value) || 0), 0);
        const lines = params.map(
          (p) => `<div style="display:flex;justify-content:space-between;gap:14px"><span>${p.marker ?? ""}${p.seriesName}</span><strong>${p.value ?? 0}</strong></div>`,
        );
        return [
          `<div style="font-weight:600;margin-bottom:4px">持续 ${day} 日（共 ${total} 条）</div>`,
          ...lines,
          `<div style="margin-top:5px;font-size:11px;opacity:0.7">点击该列任意位置展开个股</div>`,
        ].join("");
      },
    },
    xAxis: {
      type: "category",
      data: xs,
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
        ...(selectedIdx >= 0
          ? {
              markLine: {
                silent: true,
                symbol: "none",
                animation: false,
                lineStyle: { color: C.clay, width: 1.5, type: "dashed" },
                label: {
                  show: true,
                  position: "insideEndTop",
                  formatter: `${selectedDuration}日`,
                  color: C.clay,
                  fontSize: 11,
                  fontWeight: 600,
                },
                data: [{ xAxis: selectedIdx }],
              },
            }
          : {}),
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
    <div role="img" aria-label={`MA5 大于 MA20 持续时长分布直方图，共 ${totalSamples} 个样本，点击任意列查看明细`}>
      <ReactECharts
        option={option}
        style={{ height }}
        notMerge
        lazyUpdate
        onChartReady={bindZr}
      />
    </div>
  );
}
