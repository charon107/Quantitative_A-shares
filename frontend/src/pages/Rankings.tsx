import { useState } from "react";
import { useKline, useRankings } from "../api/client";
import type { RankMetric } from "../api/types";
import { Card, CardHeader } from "../components/Card";
import { ErrorState, Loading } from "../components/States";
import { ExpandToggle } from "../components/ExpandToggle";
import { IconClose } from "../components/Icons";
import { KlineChart } from "../charts/KlineChart";
import { fmtAmount, fmtPct, fmtPrice, fmtTurn, signArrow, signClass } from "../lib/format";

type Tab = { key: string; label: string; metric: RankMetric; asc: boolean };
const TABS: Tab[] = [
  { key: "gain", label: "涨幅榜", metric: "pctChg", asc: false },
  { key: "loss", label: "跌幅榜", metric: "pctChg", asc: true },
  { key: "amount", label: "成交额", metric: "amount", asc: false },
  { key: "turn", label: "换手率", metric: "turn", asc: false },
];

const INITIAL_ROWS = 10;

export function Rankings({ onOpenStock }: { onOpenStock: (code: string) => void }) {
  const [tab, setTab] = useState<Tab>(TABS[0]);
  const [picked, setPicked] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const q = useRankings(tab.metric, 50, tab.asc);
  const kline = useKline(picked);

  const rows = q.data ?? [];
  const shown = expanded ? rows : rows.slice(0, INITIAL_ROWS);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="排行榜"
          subtitle="全市场最新一日 · Top 50 · 点击行内速览 K 线"
          right={
            <div
              role="tablist"
              aria-label="排行榜维度"
              className="inline-flex rounded-xl border border-line bg-panel2 p-1"
            >
              {TABS.map((t) => {
                const active = tab.key === t.key;
                return (
                  <button
                    key={t.key}
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setTab(t);
                      setExpanded(false);
                    }}
                    className={`min-h-[30px] rounded-lg px-3 py-1 text-xs font-medium transition active:scale-[0.98] ${
                      active ? "bg-panel text-clay shadow-soft" : "text-muted hover:text-ink"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          }
        />
        <div className="px-2 pb-4">
          {q.isLoading ? (
            <Loading />
          ) : q.error ? (
            <div className="p-4"><ErrorState error={q.error} /></div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-muted">
                      <th className="px-3 py-2.5 font-medium">#</th>
                      <th className="px-3 py-2.5 font-medium">名称</th>
                      <th className="px-3 py-2.5 font-medium">代码</th>
                      <th className="px-3 py-2.5 text-right font-medium">最新价</th>
                      <th className="px-3 py-2.5 text-right font-medium">涨跌幅</th>
                      <th className="px-3 py-2.5 text-right font-medium">成交额</th>
                      <th className="px-3 py-2.5 text-right font-medium">换手率</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((row, i) => {
                      const selected = picked === row.code;
                      const arrow = signArrow(row.pctChg);
                      return (
                        <tr
                          key={row.code}
                          tabIndex={0}
                          aria-selected={selected}
                          onClick={() => setPicked(row.code)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setPicked(row.code);
                            }
                          }}
                          className={`cursor-pointer border-b border-line/60 transition hover:bg-panel2/80 ${
                            selected ? "bg-clay/10" : ""
                          }`}
                        >
                          <td className="px-3 py-2.5 nums text-muted">{i + 1}</td>
                          <td className="px-3 py-2.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenStock(row.code);
                              }}
                              className="min-h-[28px] font-medium text-ink underline-offset-2 hover:text-clay hover:underline"
                              title="查看个股详情"
                            >
                              {row.code_name ?? "—"}
                            </button>
                          </td>
                          <td className="px-3 py-2.5 nums text-xs text-muted">{row.code}</td>
                          <td className="px-3 py-2.5 text-right nums">{fmtPrice(row.close)}</td>
                          <td className={`px-3 py-2.5 text-right nums font-medium ${signClass(row.pctChg)}`}>
                            {arrow && <span aria-hidden className="mr-0.5 text-[11px]">{arrow}</span>}
                            {fmtPct(row.pctChg)}
                          </td>
                          <td className="px-3 py-2.5 text-right nums">{fmtAmount(row.amount)}</td>
                          <td className="px-3 py-2.5 text-right nums">{fmtTurn(row.turn)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <ExpandToggle
                expanded={expanded}
                hiddenCount={rows.length - INITIAL_ROWS}
                onToggle={() => setExpanded((v) => !v)}
              />
            </>
          )}
        </div>
      </Card>

      {picked && (
        <Card>
          <CardHeader
            title={`K 线速览 · ${kline.data?.code_name ?? picked}`}
            right={
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onOpenStock(picked)}
                  className="min-h-[32px] rounded-lg px-2.5 text-xs font-medium text-clay transition hover:bg-clay/10"
                >
                  在个股查询打开
                </button>
                <button
                  onClick={() => setPicked(null)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-line bg-panel px-2.5 py-1 text-xs font-medium text-muted transition hover:text-ink"
                >
                  <IconClose size={13} />
                  <span>收起</span>
                </button>
              </div>
            }
          />
          <div className="px-2 pb-3">
            {kline.isLoading ? <Loading /> : kline.error ? <div className="p-4"><ErrorState error={kline.error} /></div> : (
              <KlineChart points={kline.data?.points ?? []} height={360} />
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
