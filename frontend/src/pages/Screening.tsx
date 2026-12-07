import { useEffect, useMemo, useState } from "react";
import { useScreening, useScreeningChart, useScreeningYears } from "../api/client";
import type { ScreeningRow } from "../api/types";
import { Card, CardHeader } from "../components/Card";
import { IconClose } from "../components/Icons";
import { Empty, ErrorState, Loading } from "../components/States";
import { YearCombobox } from "../components/YearCombobox";
import { ScreeningChart } from "../charts/ScreeningChart";

const pct = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(2)}%`);
const yi = (v: number | null) => (v == null ? "—" : `${(v / 1e8).toFixed(2)} 亿`);
const ratio = (v: number | null) => (v == null ? "—" : v.toFixed(2));

type SortKey = "roe" | "netprofit_yoy" | "debt_ratio" | "cfo_np_ratio" | "net_profit";

const SORT_COLS: { key: SortKey; label: string }[] = [
  { key: "roe", label: "ROE" },
  { key: "netprofit_yoy", label: "净利增速" },
  { key: "debt_ratio", label: "总债务/总资产" },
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
  const chart = useScreeningChart(year, picked);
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

  const toggleSort = (key: SortKey) => {
    setSort((prev) => {
      if (prev?.key === key) return { key, asc: !prev.asc };
      return { key, asc: false };
    });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="基本面选股"
          subtitle="逐年回测池 · 近5年 ROE≥15%(最低≥10%) / 净利增速≥10% / 净利CAGR≥15% / 总债务/总资产<50% / 现金流÷净利≥0.7 · 剔除银行股"
        />
        {years.data && years.data.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5 border-b border-line/60 px-5 pb-3.5">
            <span className="text-xs font-medium text-muted">选股年份</span>
            <YearCombobox
              years={years.data}
              value={year}
              onChange={(y) => {
                setYear(y);
                setPicked(null);
              }}
            />
            {rows.length > 0 && (
              <span className="nums ml-auto text-xs text-muted">入选 {rows.length} 只 · 点击表头可排序</span>
            )}
          </div>
        )}
        <div className="px-2 pb-4">
          {years.isLoading || list.isLoading ? (
            <Loading />
          ) : list.error ? (
            <div className="p-4"><ErrorState error={list.error} /></div>
          ) : sortedRows.length === 0 ? (
            <Empty label="该年份暂无符合基本面条件的股票，可切换其他年份查看。" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="px-3 py-2.5 font-medium">#</th>
                    <th className="px-3 py-2.5 font-medium">名称</th>
                    <th className="px-3 py-2.5 font-medium">代码</th>
                    {SORT_COLS.map((col) => {
                      const active = sort?.key === col.key;
                      return (
                        <th
                          key={col.key}
                          aria-sort={active ? (sort.asc ? "ascending" : "descending") : "none"}
                          className="px-3 py-2.5 text-right font-medium"
                        >
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key)}
                            className={`inline-flex min-h-[28px] items-center gap-1 rounded px-1 transition hover:text-ink ${
                              active ? "font-semibold text-clay" : ""
                            }`}
                          >
                            <span>{col.label}</span>
                            <span aria-hidden className="text-[11px]">
                              {active ? (sort.asc ? "▲" : "▼") : "↕"}
                            </span>
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((row: ScreeningRow, i) => {
                    const selected = picked === row.code;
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
                        <td className="px-3 py-2.5 text-right nums">{pct(row.roe)}</td>
                        <td className="px-3 py-2.5 text-right nums">{pct(row.netprofit_yoy)}</td>
                        <td className="px-3 py-2.5 text-right nums">{pct(row.debt_ratio)}</td>
                        <td className="px-3 py-2.5 text-right nums">{ratio(row.cfo_np_ratio)}</td>
                        <td className="px-3 py-2.5 text-right nums">{yi(row.net_profit)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {picked && year != null && (
        <Card>
          <CardHeader
            title={`股价图 · ${chart.data?.code_name ?? picked}`}
            subtitle={`${year} 年初起 · 截止 ${chart.data?.next_pub ?? "最新"} · 虚线为财报公布日 · 悬停看相对财报日的超额收益`}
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
            {chart.isLoading ? (
              <Loading />
            ) : chart.error ? (
              <div className="p-4"><ErrorState error={chart.error} /></div>
            ) : (
              <ScreeningChart
                stock={chart.data?.stock ?? []}
                index={chart.data?.index ?? []}
                pubDates={chart.data?.pub_dates ?? []}
                nextPub={chart.data?.next_pub ?? null}
              />
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
