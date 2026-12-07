import { useEffect, useMemo, useState } from "react";
import { useScreening, useScreeningChart, useScreeningYears } from "../api/client";
import type { ScreeningRow } from "../api/types";
import { FavoriteStar } from "../components/FavoriteStar";
import { Empty, ErrorState, Loading } from "../components/States";
import { YearCombobox } from "../components/YearCombobox";
import { ScreeningChart } from "../charts/ScreeningChart";

const pct = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`);
const yi = (v: number | null) => (v == null ? "—" : `${(v / 1e8).toFixed(1)}亿`);
const ratio = (v: number | null) => (v == null ? "—" : v.toFixed(2));

type SortKey = "roe" | "netprofit_yoy" | "debt_ratio" | "cfo_np_ratio" | "net_profit";

const SORT_COLS: { key: SortKey; label: string }[] = [
  { key: "roe", label: "ROE" },
  { key: "netprofit_yoy", label: "净利增速" },
  { key: "debt_ratio", label: "债务比" },
  { key: "cfo_np_ratio", label: "现金流/净利" },
  { key: "net_profit", label: "净利润" },
];

export function Screening({ onOpenStock }: { onOpenStock: (code: string) => void }) {
  const years = useScreeningYears();
  const [year, setYear] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean } | null>(null);

  useEffect(() => {
    if (year == null && years.data && years.data.length > 0) {
      setYear(years.data[years.data.length - 1]);
    }
  }, [years.data, year]);

  const list = useScreening(year);
  const rows = list.data ?? [];

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    return [...rows].sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return sort.asc ? av - bv : bv - av;
    });
  }, [rows, sort]);

  // 切换年份后默认选中第一只，右侧回测图即时展示
  useEffect(() => {
    if (sortedRows.length > 0 && (!picked || !sortedRows.some((r) => r.code === picked))) {
      setPicked(sortedRows[0].code);
    }
  }, [sortedRows, picked]);

  const activeRow = sortedRows.find((r) => r.code === picked) ?? sortedRows[0] ?? null;
  const chart = useScreeningChart(year, activeRow?.code ?? null);

  const toggleSort = (key: SortKey) => {
    setSort((prev) => (prev?.key === key ? { key, asc: !prev.asc } : { key, asc: false }));
  };

  return (
    <div className="space-y-5">
      {/* 顶部无框策略条件与年份/排序条 */}
      <div className="space-y-3 border-b border-line pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {years.data && years.data.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted">选股年份</span>
                <YearCombobox
                  years={years.data}
                  value={year}
                  onChange={(y) => {
                    setYear(y);
                    setPicked(null);
                  }}
                />
              </div>
            )}
            {rows.length > 0 && (
              <span className="nums text-xs text-muted">入选 {rows.length} 只</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-muted">排序</span>
            {SORT_COLS.map((col) => {
              const active = sort?.key === col.key;
              return (
                <button
                  key={col.key}
                  type="button"
                  onClick={() => toggleSort(col.key)}
                  className={`min-h-[30px] rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active ? "bg-clay/12 text-clay" : "bg-panel2 text-muted hover:text-ink"
                  }`}
                >
                  {col.label}
                  {active && <span className="ml-1">{sort.asc ? "▲" : "▼"}</span>}
                </button>
              );
            })}
          </div>
        </div>
        <p className="text-xs text-muted">
          策略条件：近 5 年 ROE ≥ 15%（最低 ≥ 10%）/ 净利增速 ≥ 10% / 净利 CAGR ≥ 15% / 总债务/总资产 &lt; 50% / 现金流÷净利 ≥ 0.7 · 剔除银行股
        </p>
      </div>

      {years.isLoading || list.isLoading ? (
        <Loading label="加载选股池…" />
      ) : list.error ? (
        <ErrorState error={list.error} />
      ) : sortedRows.length === 0 ? (
        <Empty label="该年份暂无符合基本面条件的股票，可切换其他年份查看。" />
      ) : (
        /* 主从分栏视图：左选股清单 + 右回测超额收益图 */
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-0 lg:divide-x lg:divide-line">
          <div className="lg:col-span-5 lg:max-h-[calc(100vh-13rem)] lg:overflow-y-auto lg:pr-5">
            <div className="divide-y divide-line/60">
              {sortedRows.map((row: ScreeningRow, i) => {
                const selected = activeRow?.code === row.code;
                return (
                  <button
                    key={row.code}
                    type="button"
                    onClick={() => setPicked(row.code)}
                    aria-pressed={selected}
                    className={`w-full rounded-lg px-2.5 py-3 text-left transition ${
                      selected ? "bg-clay/10" : "hover:bg-panel2/75"
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span className={`nums text-xs font-semibold ${selected ? "text-clay" : "text-muted"}`}>
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className={`truncate text-sm font-semibold ${selected ? "text-clay" : "text-ink"}`}>
                          {row.code_name ?? "—"}
                        </span>
                        <span className="nums shrink-0 text-xs text-muted">{row.code}</span>
                      </div>
                      <span className="nums shrink-0 text-xs font-semibold text-ink">
                        ROE {pct(row.roe)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 pl-6 text-xs text-muted">
                      <span className="nums">增速 {pct(row.netprofit_yoy)}</span>
                      <span className="nums">债务 {pct(row.debt_ratio)}</span>
                      <span className="nums">现净比 {ratio(row.cfo_np_ratio)}</span>
                      <span className="nums">净利 {yi(row.net_profit)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 lg:sticky lg:top-16 lg:col-span-7 lg:self-start lg:pl-7">
            {activeRow && year != null && (
              <div key={`${year}-${activeRow.code}`} className="animate-view-in space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                  <div className="flex items-center gap-1.5">
                    <FavoriteStar code={activeRow.code} name={activeRow.code_name} />
                    <div>
                      <div className="flex items-baseline gap-2.5">
                        <h3 className="text-xl font-semibold text-ink">
                          {chart.data?.code_name ?? activeRow.code_name ?? activeRow.code}
                        </h3>
                        <span className="nums text-xs text-muted">{activeRow.code}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {year} 年初起 · 截止 {chart.data?.next_pub ?? "最新"} · 虚线为财报公布日 · 悬停查看超额收益
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => onOpenStock(activeRow.code)}
                    className="min-h-[34px] rounded-lg border border-clay/40 bg-clay/10 px-3 py-1.5 text-xs font-medium text-clay transition hover:bg-clay/15 active:scale-[0.98]"
                  >
                    进入完整研究 →
                  </button>
                </div>

                {chart.isLoading ? (
                  <Loading label="加载回测股价图…" />
                ) : chart.error ? (
                  <ErrorState error={chart.error} />
                ) : (
                  <ScreeningChart
                    stock={chart.data?.stock ?? []}
                    index={chart.data?.index ?? []}
                    pubDates={chart.data?.pub_dates ?? []}
                    nextPub={chart.data?.next_pub ?? null}
                    height={500}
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
