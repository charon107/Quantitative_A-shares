// Apple HIG 自适应浅色/深色 ECharts 主题（与 src/lib/theme.ts & src/index.css 同源）
import type { EChartsOption } from "echarts";
import { useThemeMode } from "../lib/theme";

export interface ChartPalette {
  cream: string;
  panel: string;
  ink: string;
  muted: string;
  line: string;
  grid: string;
  clay: string; // 主线条 / 交互强调（钴蓝）
  clayDark: string;
  up: string; // 上涨红（A股「红涨绿跌」）
  down: string; // 下跌绿
  amber: string; // 进行中 / 辅助金
  blue: string; // 次级对照线（青蓝，与 clay 明显区分）
  dataZoomFill: string;
  markAreaFill: string;
}

const LIGHT_C: ChartPalette = {
  cream: "#F5F5F7",
  panel: "#FFFFFF",
  ink: "#1D1D1F",
  muted: "#585860",
  line: "#D8D8DF",
  grid: "#EAEAEF",
  clay: "#0A58CA",
  clayDark: "#084298",
  up: "#B8251E",
  down: "#146C3B",
  amber: "#C47F17",
  blue: "#0F766E",
  dataZoomFill: "rgba(10, 88, 202, 0.12)",
  markAreaFill: "rgba(10, 88, 202, 0.10)",
};

const DARK_C: ChartPalette = {
  cream: "#0C0D10",
  panel: "#16181D",
  ink: "#F5F5F7",
  muted: "#A1A1AA",
  line: "#2E323B",
  grid: "#23262E",
  clay: "#5EA0FF",
  clayDark: "#7DB4FF",
  up: "#FF6E63",
  down: "#3AD282",
  amber: "#F3B73F",
  blue: "#38BDF8",
  dataZoomFill: "rgba(94, 160, 255, 0.16)",
  markAreaFill: "rgba(94, 160, 255, 0.14)",
};

const LIGHT_MA = ["#0A58CA", "#C47F17", "#D95F02", "#7B5EA7"];
const DARK_MA = ["#5EA0FF", "#F3B73F", "#FB923C", "#B794F4"];

const FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Inter", "Noto Sans SC", sans-serif';
const MONO_FONT = '"SF Mono", "IBM Plex Mono", ui-monospace, monospace';

export function buildChartTheme(dark: boolean) {
  const c = dark ? DARK_C : LIGHT_C;
  const maColors = dark ? DARK_MA : LIGHT_MA;
  const axisBase = {
    axisLine: { lineStyle: { color: c.line } },
    axisTick: { show: false },
    axisLabel: { color: c.muted, fontFamily: MONO_FONT, fontSize: 11 },
    splitLine: { lineStyle: { color: c.grid, type: "dashed" as const } },
  };
  const tooltipBase = {
    backgroundColor: dark ? "rgba(26, 28, 35, 0.96)" : "rgba(255, 255, 255, 0.96)",
    borderColor: c.line,
    borderWidth: 1,
    textStyle: { color: c.ink, fontFamily: FONT, fontSize: 12 },
    padding: [10, 12] as [number, number],
    extraCssText: dark
      ? "box-shadow: 0 12px 32px rgba(0,0,0,0.45); border-radius: 10px;"
      : "box-shadow: 0 8px 24px rgba(0,0,0,0.10); border-radius: 10px;",
  };
  const baseOption = (extra: Record<string, unknown>): EChartsOption =>
    ({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT, color: c.ink },
      animationDuration:
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
          ? 0
          : 260,
      ...extra,
    }) as EChartsOption;

  return { C: c, MA_COLORS: maColors, axisBase, tooltipBase, baseOption, dark };
}

/** 响应式订阅前端主题（手动切换太阳/月亮 或 默认跟随系统），即时更新全部图表 */
export function useChartTheme() {
  const mode = useThemeMode();
  return buildChartTheme(mode === "dark");
}

// 兼容静态导入（供非 Hook 场景参考）
const initial = buildChartTheme(false);
export const C = initial.C;
export const MA_COLORS = initial.MA_COLORS;
export const axisBase = initial.axisBase;
export const tooltipBase = initial.tooltipBase;
export const baseOption = initial.baseOption;
