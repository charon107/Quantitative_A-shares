import { useEffect, useState } from "react";
import { useKline, useRankings } from "../api/client";
import type { RankMetric } from "../api/types";
import { FavoriteStar } from "../components/FavoriteStar";
import { Empty, ErrorState, Loading } from "../components/States";
import { KlineChart } from "../charts/KlineChart";
import { fmtAmount, fmtPct, fmtPrice, fmtTurn, signArrow, signClass } from "../lib/format";

type Tab = { key: string; label: string; metric: RankMetric; asc: boolean };
const TABS: Tab[] = [
  { key: "gain", label: "涨幅榜", metric: "pctChg", asc: false },
  { key: "loss", label: "跌幅榜", metric: "pctChg", asc: true },
  { key: "amount", label: "成交额", metric: "amount", asc: false },
  { key: "turn", label: "换手率", metric: "turn", asc: false },
];

export function Rankings({ onOpenStock }: { onOpenStock: (code: string) => void }) {
  const [tab, setTab] = useState<Tab>(TABS[0]);
  const [picked, setPicked] = useState<string | null>(null);
  const q = useRankings(tab.metric, 50, tab.asc);
  const rows = q.data ?? [];

  // 默认自动选中榜首，右侧舞台即刻展示 K 线
  useEffect(() => {
    if (rows.length > 0 && (!picked || !rows.some((r) => r.code === picked))) {
      setPicked(rows[0].code);
    }
  }, [rows, picked]);

  const activeRow = rows.find((r) => r.code === picked) ?? rows[0] ?? null;
  const kline = useKline(activeRow?.code ?? null);

  const stepPick = (delta: number) => {
    if (!rows.length || !activeRow) return;
    const idx = rows.findIndex((r) => r.code === activeRow.code);
    const next = rows[Math.max(0, Math.min(rows.length - 1, idx + delta))];
    if (next) setPicked(next.code);
  };

  return (
    <div className="space-y-5">
      {/* 顶部无框下划线维度导航 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <div role="tablist" aria-label="排行榜维度" className="flex gap-1 overflow-x-auto overflow-y-hidden">
          {TABS.map((t) => {
            const active = tab.key === t.key;
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(t);
                  setPicked(null);
                }}
                className={`relative min-h-[42px] whitespace-nowrap px-3.5 py-2 text-sm font-medium transition ${
                  active ? "text-clay" : "text-muted hover:text-ink"
                }`}
              >
                {t.label}
                {active && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-clay" />}
              </button>
            );
          })}
        </div>
        <span className="pb-2 text-xs text-muted">全市场最新一日 · Top 50 · 点选左侧实时联动右侧 K 线</span>
      </div>

      {q.isLoading ? (
        <Loading label="加载排行榜…" />
      ) : q.error ? (
        <ErrorState error={q.error} />
      ) : rows.length === 0 ? (
        <Empty label="暂无排行榜数据" />
      ) : (
        /* 主从分栏视图（Master-Detail Split View） */
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-0 lg:divide-x lg:divide-line">
          {/* 左栏：独立滚动榜单列表 */}
          <div
            className="lg:col-span-5 lg:max-h-[calc(100vh-11.5rem)] lg:overflow-y-auto lg:pr-5"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                stepPick(1);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                stepPick(-1);
              }
            }}
          >
            <div className="divide-y divide-line/60">
              {rows.map((row, i) => {
                const selected = activeRow?.code === row.code;
                const arrow = signArrow(row.pctChg);
                return (
                  <button
                    key={row.code}
                    type="button"
                    onClick={() => setPicked(row.code)}
                    aria-pressed={selected}
                    className={`grid w-full grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition ${
                      selected ? "bg-clay/10" : "hover:bg-panel2/75"
                    }`}
                  >
                    <span className={`nums text-xs font-semibold ${selected ? "text-clay" : "text-muted"}`}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className={`truncate text-sm font-medium ${selected ? "text-clay" : "text-ink"}`}>
                          {row.code_name ?? "—"}
                        </span>
                        <span className="nums shrink-0 text-xs text-muted">{row.code}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-3 text-xs text-muted">
                        <span className="nums">额 {fmtAmount(row.amount)}</span>
                        <span className="nums">换 {fmtTurn(row.turn)}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="nums text-sm font-medium text-ink">{fmtPrice(row.close)}</div>
                      <div className={`nums text-xs font-semibold ${signClass(row.pctChg)}`}>
                        {arrow && <span aria-hidden className="mr-0.5 text-[10px]">{arrow}</span>}
                        {fmtPct(row.pctChg)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 右栏：粘性实时 K 线预览舞台 */}
          <div className="min-w-0 lg:sticky lg:top-16 lg:col-span-7 lg:self-start lg:pl-7">
            {activeRow && (
              <div key={activeRow.code} className="animate-view-in space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                  <div className="flex items-center gap-1.5">
                    <FavoriteStar code={activeRow.code} name={activeRow.code_name} />
                    <div>
                      <div className="flex items-baseline gap-2.5">
                        <h3 className="text-xl font-semibold text-ink">
                          {activeRow.code_name ?? activeRow.code}
                        </h3>
                        <span className="nums text-xs text-muted">{activeRow.code}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                        <span className="nums text-sm font-semibold text-ink">
                          {fmtPrice(activeRow.close)}
                        </span>
                        <span className={`nums font-semibold ${signClass(activeRow.pctChg)}`}>
                          {signArrow(activeRow.pctChg)} {fmtPct(activeRow.pctChg)}
                        </span>
                        <span className="nums">成交额 {fmtAmount(activeRow.amount)}</span>
                        <span className="nums">换手率 {fmtTurn(activeRow.turn)}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => onOpenStock(activeRow.code)}
                    className="min-h-[34px] rounded-lg border border-clay/40 bg-clay/10 px-3 py-1.5 text-xs font-medium text-clay transition hover:bg-clay/15 active:scale-[0.98]"
                  >
                    进入完整研究 →
                  </button>
                </div>

                {kline.isLoading ? (
                  <Loading label="加载 K 线…" />
                ) : kline.error ? (
                  <ErrorState error={kline.error} />
                ) : (
                  <KlineChart
                    points={kline.data?.points ?? []}
                    pubDates={kline.data?.pub_dates ?? []}
                    height={450}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
