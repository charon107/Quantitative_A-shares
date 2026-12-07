import type { Config } from "tailwindcss";

// Apple HIG 启发的语义色板与自适应主题 Token（定义于 src/index.css CSS Variables）
// 兼容原语义别名（cream/panel/panel2/clay/up/down），同时自动响应 Light / Dark / Increase Contrast
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cream: "rgb(var(--c-canvas) / <alpha-value>)", // 画布底色
        panel: "rgb(var(--c-surface) / <alpha-value>)", // 主卡片表面
        panel2: "rgb(var(--c-subtle) / <alpha-value>)", // 次级控件槽 / hover 面
        ink: "rgb(var(--c-ink) / <alpha-value>)", // 主文本
        muted: "rgb(var(--c-muted) / <alpha-value>)", // 次级文本（≥ 5.9:1）
        line: "rgb(var(--c-line) / <alpha-value>)", // 细分隔线
        clay: "rgb(var(--c-accent) / <alpha-value>)", // 交互强调色（文本 / 描边 / 选中态）
        clayDark: "rgb(var(--c-accent-hover) / <alpha-value>)", // 交互 hover
        accentFill: "rgb(var(--c-accent-fill) / <alpha-value>)", // 实心主按钮底色（白字 ≥ 5.4:1）
        up: "rgb(var(--c-up) / <alpha-value>)", // 上涨 / 买入文本（红）
        upFill: "rgb(var(--c-up-fill) / <alpha-value>)", // 上涨 / 买入按钮底色
        down: "rgb(var(--c-down) / <alpha-value>)", // 下跌 / 卖出文本（绿）
        downFill: "rgb(var(--c-down-fill) / <alpha-value>)", // 下跌 / 卖出按钮底色
        amber: "rgb(var(--c-amber) / <alpha-value>)", // 进行中 / 警示文本（高对比琥珀）
        danger: "rgb(var(--c-danger) / <alpha-value>)", // 错误 / 破坏性操作（与涨跌分离）
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Text"',
          '"SF Pro Display"',
          '"PingFang SC"',
          '"Inter"',
          '"Noto Sans SC"',
          "system-ui",
          "sans-serif",
        ],
        mono: [
          '"SF Mono"',
          '"IBM Plex Mono"',
          '"PingFang SC"',
          '"Noto Sans SC"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "sans-serif",
        ],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(0, 0, 0, 0.04), 0 1px 3px rgba(0, 0, 0, 0.03)",
        lift: "0 10px 30px -6px rgba(0, 0, 0, 0.12), 0 2px 8px -2px rgba(0, 0, 0, 0.06)",
      },
      borderRadius: {
        xl: "0.75rem",
        "2xl": "1rem",
      },
    },
  },
  plugins: [],
} satisfies Config;
