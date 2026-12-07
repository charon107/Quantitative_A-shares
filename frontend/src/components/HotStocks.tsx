import { useHotStocks } from "../api/client";
import type { HotStock } from "../api/types";
import { Card, CardHeader } from "./Card";
import { ErrorState, Loading } from "./States";
import { fmtPct, fmtPrice, signArrow, signClass } from "../lib/format";

function parseConcepts(s: string | null): string[] {
  if (!s) return [];
  try {
    const arr = JSON.parse(s);
    return Array.isArray(arr) ? arr.map(String).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function fmtHot(v: number | null): string {
  if (v == null) return "—";
  return v >= 10000 ? `${(v / 10000).toFixed(1)} 万` : `${v}`;
}

function HotRow({ h, onPick }: { h: HotStock; onPick: (code: string) => void }) {
  const concepts = parseConcepts(h.concept).slice(0, 2);
  const arrow = signArrow(h.pct_change);
  return (
    <button
      onClick={() => onPick(h.code)}
      className="grid min-h-[54px] w-full grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-panel2/80 active:scale-[0.995]"
    >
      <span className="nums text-center text-sm font-semibold text-clay">{h.rank_no ?? "·"}</span>
      <div className="min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="truncate font-medium text-ink">{h.code_name ?? h.code}</span>
          <span className="nums shrink-0 text-xs text-muted">{h.code}</span>
        </div>
        {(concepts.length > 0 || h.rank_reason) && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {concepts.map((c) => (
              <span key={c} className="rounded-md bg-panel2 px-2 py-0.5 text-xs text-muted">
                {c}
              </span>
            ))}
            {h.rank_reason && <span className="truncate text-xs text-muted">{h.rank_reason}</span>}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <span className="nums w-16 text-right text-sm text-ink">{fmtPrice(h.current_price)}</span>
        <span className={`nums flex w-20 items-center justify-end gap-0.5 text-sm font-medium ${signClass(h.pct_change)}`}>
          {arrow && <span aria-hidden className="text-[11px]">{arrow}</span>}
          <span>{fmtPct(h.pct_change)}</span>
        </span>
        <span className="nums hidden w-16 text-right text-xs text-muted sm:block" title="同花顺热度值">
          {fmtHot(h.hot)}
        </span>
      </div>
    </button>
  );
}

/** 个股查询页未搜索时的默认内容：同花顺人气榜（点击直达个股 K线）。 */
export function HotStocks({ onPick }: { onPick: (code: string) => void }) {
  const q = useHotStocks();
  const rows = q.data ?? [];
  const date = rows[0]?.trade_date;

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        在顶部搜索栏（<kbd className="rounded border border-line bg-panel px-1.5 py-0.5 text-xs">⌘K</kbd>）或下方搜索框输入代码/名称，或直接点选<span className="font-medium text-clay">同花顺人气榜</span>查看 K 线。
      </p>
      <Card>
        <CardHeader
          title="同花顺人气榜"
          subtitle={`市场今日关注热度${date ? ` · 截至 ${date}` : ""}`}
        />
        <div className="divide-y divide-line/50 px-2 pb-3">
          {q.isLoading ? (
            <Loading />
          ) : q.error ? (
            <div className="p-4"><ErrorState error={q.error} /></div>
          ) : rows.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted">暂无人气榜数据</div>
          ) : (
            rows.map((h) => <HotRow key={h.code} h={h} onPick={onPick} />)
          )}
        </div>
      </Card>
    </div>
  );
}
