import { useState } from "react";
import { useEarnings } from "../api/client";
import { Empty, Loading } from "./States";
import { ExpandToggle } from "./ExpandToggle";

const INITIAL_ROWS = 6;

const POSITIVE_TYPES = new Set(["预增", "扭亏", "续盈", "略增"]);
const NEGATIVE_TYPES = new Set(["预减", "首亏", "续亏", "略减"]);

const typeClass = (t: string | null) =>
  t == null ? "text-muted" : POSITIVE_TYPES.has(t) ? "text-up" : NEGATIVE_TYPES.has(t) ? "text-down" : "text-ink";

const fmtYi = (v: number | null) => (v == null ? "—" : `${(v / 1e8).toFixed(2)} 亿`);

const fmtPctRange = (lo: number | null, hi: number | null) => {
  const f = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;
  if (lo == null && hi == null) return "—";
  if (lo != null && hi != null) return lo === hi ? f(lo) : `${f(lo)} ~ ${f(hi)}`;
  return f((lo ?? hi) as number);
};

const fmtYiRange = (lo: number | null, hi: number | null) => {
  if (lo == null && hi == null) return "—";
  if (lo != null && hi != null && lo !== hi) return `${(lo / 1e8).toFixed(2)} ~ ${(hi / 1e8).toFixed(2)} 亿`;
  return fmtYi(lo ?? hi);
};

const fmtPct = (v: number | null) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(2)}%`);
const fmtRatio = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(2)}%`);

export function EarningsPanel({ code }: { code: string }) {
  const q = useEarnings(code);
  const [fcExpanded, setFcExpanded] = useState(false);
  const [exExpanded, setExExpanded] = useState(false);

  if (q.isLoading) return <Loading label="加载业绩动态…" />;
  if (q.error || !q.data) return <Empty label="暂无业绩预告或业绩快报记录" />;

  const forecasts = [...q.data.forecasts].reverse();
  const express = [...q.data.express].reverse();
  if (forecasts.length === 0 && express.length === 0) {
    return <Empty label="暂无业绩预告或业绩快报记录" />;
  }

  const fcShown = fcExpanded ? forecasts : forecasts.slice(0, INITIAL_ROWS);
  const exShown = exExpanded ? express : express.slice(0, INITIAL_ROWS);

  return (
    <div className="space-y-6">
      {forecasts.length > 0 && (
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <h4 className="text-sm font-semibold text-ink">业绩预告</h4>
            <span className="text-xs text-muted">早于正式财报披露</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="py-2 pr-3 font-medium">报告期</th>
                  <th className="px-3 py-2 font-medium">公告日</th>
                  <th className="px-3 py-2 font-medium">类型</th>
                  <th className="px-3 py-2 text-right font-medium">预告净利润</th>
                  <th className="py-2 pl-3 text-right font-medium">变动幅度</th>
                </tr>
              </thead>
              <tbody>
                {fcShown.map((row) => (
                  <tr key={`${row.end_date}-${row.ann_date}`} className="border-b border-line/60 hover:bg-panel2/60">
                    <td className="py-2.5 pr-3 nums">{row.end_date}</td>
                    <td className="px-3 py-2.5 nums text-xs text-muted">{row.ann_date}</td>
                    <td className={`px-3 py-2.5 font-medium ${typeClass(row.type)}`}>
                      {POSITIVE_TYPES.has(row.type ?? "") ? "▲ " : NEGATIVE_TYPES.has(row.type ?? "") ? "▼ " : ""}
                      {row.type ?? "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right nums">
                      {fmtYiRange(row.net_profit_min, row.net_profit_max)}
                    </td>
                    <td className="py-2.5 pl-3 text-right nums">
                      {fmtPctRange(row.p_change_min, row.p_change_max)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ExpandToggle
            expanded={fcExpanded}
            hiddenCount={forecasts.length - INITIAL_ROWS}
            onToggle={() => setFcExpanded((v) => !v)}
          />
        </div>
      )}

      {express.length > 0 && (
        <div className={forecasts.length > 0 ? "border-t border-line/70 pt-6" : ""}>
          <h4 className="mb-2 text-sm font-semibold text-ink">业绩快报</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="py-2 pr-3 font-medium">报告期</th>
                  <th className="px-3 py-2 font-medium">公告日</th>
                  <th className="px-3 py-2 text-right font-medium">营收</th>
                  <th className="px-3 py-2 text-right font-medium">净利润</th>
                  <th className="px-3 py-2 text-right font-medium">ROE(摊薄)</th>
                  <th className="py-2 pl-3 text-right font-medium">扣非净利同比</th>
                </tr>
              </thead>
              <tbody>
                {exShown.map((row) => (
                  <tr key={row.end_date} className="border-b border-line/60 hover:bg-panel2/60">
                    <td className="py-2.5 pr-3 nums">{row.end_date}</td>
                    <td className="px-3 py-2.5 nums text-xs text-muted">{row.ann_date ?? "—"}</td>
                    <td className="px-3 py-2.5 text-right nums">{fmtYi(row.revenue)}</td>
                    <td className="px-3 py-2.5 text-right nums">{fmtYi(row.n_income)}</td>
                    <td className="px-3 py-2.5 text-right nums">{fmtRatio(row.diluted_roe)}</td>
                    <td className="py-2.5 pl-3 text-right nums">{fmtPct(row.yoy_dedu_np)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ExpandToggle
            expanded={exExpanded}
            hiddenCount={express.length - INITIAL_ROWS}
            onToggle={() => setExExpanded((v) => !v)}
          />
        </div>
      )}
    </div>
  );
}
