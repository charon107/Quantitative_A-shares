import { useEffect, useState } from "react";
import { useDayMovers } from "../api/client";
import type { MoverRow } from "../api/types";
import { ErrorState, Loading } from "./States";
import { ExpandToggle } from "./ExpandToggle";
import { IconClose } from "./Icons";
import { fmtPct, fmtPrice, signArrow, signClass } from "../lib/format";

const INITIAL_ROWS = 10;

function MoversTable({
  title,
  tone,
  rows,
  onOpenStock,
}: {
  title: string;
  tone: "up" | "down";
  rows: MoverRow[];
  onOpenStock: (code: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => setExpanded(false), [rows]);
  const shown = expanded ? rows : rows.slice(0, INITIAL_ROWS);

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${tone === "up" ? "bg-up" : "bg-down"}`} aria-hidden />
        <span className="font-semibold text-ink">{title}</span>
        <span className="nums text-xs text-muted">{rows.length} 家</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2 pr-2 font-medium">名称</th>
              <th className="px-2 py-2 font-medium">代码</th>
              <th className="px-2 py-2 text-right font-medium">开盘</th>
              <th className="px-2 py-2 text-right font-medium">最新</th>
              <th className="py-2 pl-2 text-right font-medium">涨跌幅</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const arrow = signArrow(r.pctChg);
              return (
                <tr key={r.code} className="border-b border-line/60 transition hover:bg-panel2/70">
                  <td className="py-2 pr-2">
                    <button
                      onClick={() => onOpenStock(r.code)}
                      className="min-h-[28px] text-left font-medium text-ink underline-offset-2 hover:text-clay hover:underline"
                      title="查看个股"
                    >
                      {r.code_name ?? "—"}
                    </button>
                  </td>
                  <td className="px-2 py-2 nums text-xs text-muted">{r.code}</td>
                  <td className="px-2 py-2 text-right nums">{fmtPrice(r.open)}</td>
                  <td className="px-2 py-2 text-right nums">{fmtPrice(r.close)}</td>
                  <td className={`py-2 pl-2 text-right nums font-medium ${signClass(r.pctChg)}`}>
                    {arrow && <span aria-hidden className="mr-0.5 text-[11px]">{arrow}</span>}
                    {fmtPct(r.pctChg)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ExpandToggle expanded={expanded} hiddenCount={rows.length - INITIAL_ROWS} onToggle={() => setExpanded((v) => !v)} />
    </div>
  );
}

export function DayMoversPanel({
  date,
  onClose,
  onOpenStock,
}: {
  date: string;
  onClose: () => void;
  onOpenStock: (code: string) => void;
}) {
  const q = useDayMovers(date);

  return (
    <section className="border-t border-line pt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-ink">{date} 涨跌个股明细</h3>
          <p className="mt-0.5 text-xs text-muted">点击公司名称直达个股 K 线与深度研究</p>
        </div>
        <button
          onClick={onClose}
          aria-label="收起当日明细"
          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-line bg-panel px-2.5 py-1 text-xs font-medium text-muted transition hover:text-ink"
        >
          <IconClose size={13} />
          <span>收起</span>
        </button>
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} />
      ) : (
        <div className="grid gap-8 md:grid-cols-2">
          <MoversTable title="上涨" tone="up" rows={q.data?.up ?? []} onOpenStock={onOpenStock} />
          <MoversTable title="下跌" tone="down" rows={q.data?.down ?? []} onOpenStock={onOpenStock} />
        </div>
      )}
    </section>
  );
}
