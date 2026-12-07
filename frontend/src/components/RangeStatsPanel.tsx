import type { ReactNode } from "react";
import type { RangeStats } from "../lib/rangeStats";
import { IconClose } from "./Icons";
import { fmtVolume, signArrow, signClass } from "../lib/format";

function Stat({ label, value, className = "" }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/50 py-1.5">
      <span className="text-xs text-muted">{label}</span>
      <span className={`nums text-sm font-medium ${className}`}>{value}</span>
    </div>
  );
}

export function RangeStatsPanel({ stats, onClose }: { stats: RangeStats; onClose: () => void }) {
  const yi = (stats.amount * 1000) / 1e8;
  const arrow = signArrow(stats.pctChg);
  return (
    <div className="border-y border-clay/25 bg-clay/[0.04] px-4 py-4 sm:px-5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm">
          <span className="font-semibold text-clay">区间框选统计</span>
          <span className="text-xs text-muted">
            <b className="nums text-ink">{stats.startDate}</b> ~ <b className="nums text-ink">{stats.endDate}</b> ·{" "}
            <b className="nums text-ink">{stats.count}</b> 个交易日
          </span>
        </div>
        <button
          onClick={onClose}
          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-line bg-panel px-2.5 py-1 text-xs font-medium text-muted transition hover:text-ink"
        >
          <IconClose size={13} />
          <span>清除</span>
        </button>
      </div>
      <div className="grid grid-cols-2 gap-x-8 md:grid-cols-4">
        <Stat label="起始价 / 终止价" value={`${stats.startPrice.toFixed(2)} → ${stats.endPrice.toFixed(2)}`} />
        <Stat label="均价 (VWAP)" value={stats.avgPrice.toFixed(2)} className="text-clay" />
        <Stat label="最高 / 最低" value={`${stats.high.toFixed(2)} / ${stats.low.toFixed(2)}`} />
        <Stat
          label="涨跌幅 / 振幅"
          value={`${arrow ? `${arrow} ` : ""}${stats.pctChg >= 0 ? "+" : ""}${stats.pctChg.toFixed(2)}% · ${stats.amplitude.toFixed(1)}%`}
          className={signClass(stats.pctChg)}
        />
        <Stat label="累计换手" value={`${stats.turnover.toFixed(2)}%`} />
        <Stat label="总量" value={fmtVolume(stats.volume)} />
        <Stat label="成交额" value={`${yi.toFixed(2)} 亿`} />
        <Stat label="阳 / 阴 / 平" value={`${stats.up} / ${stats.down} / ${stats.flat}`} />
      </div>
    </div>
  );
}
