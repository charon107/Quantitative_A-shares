import { useHotStocks } from "../api/client";
import type { HotStock } from "../api/types";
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

function HotRow({
  h,
  maxHot,
  onPick,
}: {
  h: HotStock;
  maxHot: number;
  onPick: (code: string) => void;
}) {
  const concepts = parseConcepts(h.concept).slice(0, 2);
  const arrow = signArrow(h.pct_change);
  const heatRatio = h.hot != null && maxHot > 0 ? Math.max(8, Math.min(100, (h.hot / maxHot) * 100)) : 0;

  return (
    <button
      onClick={() => onPick(h.code)}
      className="group relative grid min-h-[56px] w-full grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 overflow-hidden px-2 py-2.5 text-left transition hover:bg-panel2/75"
    >
      {/* 极淡热度比例进度底条，让热度高低一目了然 */}
      {heatRatio > 0 && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 bg-clay/[0.045] transition-[width] duration-500 ease-out group-hover:bg-clay/[0.08]"
          style={{ width: `${heatRatio}%` }}
        />
      )}
      <span className="nums relative text-center text-sm font-semibold text-clay">
        {h.rank_no ?? "·"}
      </span>
      <div className="relative min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="truncate font-medium text-ink group-hover:text-clay">
            {h.code_name ?? h.code}
          </span>
          <span className="nums shrink-0 text-xs text-muted">{h.code}</span>
        </div>
        {(concepts.length > 0 || h.rank_reason) && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {concepts.map((c) => (
              <span key={c} className="rounded bg-panel2 px-1.5 py-0.5 text-xs text-muted">
                {c}
              </span>
            ))}
            {h.rank_reason && <span className="truncate text-xs text-muted">{h.rank_reason}</span>}
          </div>
        )}
      </div>
      <div className="relative flex shrink-0 items-center gap-4">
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

/** 个股查询页未搜索时的默认内容：无框同花顺人气热度流。 */
export function HotStocks({ onPick }: { onPick: (code: string) => void }) {
  const q = useHotStocks();
  const rows = q.data ?? [];
  const date = rows[0]?.trade_date;
  const maxHot = rows.reduce((m, r) => Math.max(m, r.hot ?? 0), 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2.5">
        <h3 className="text-base font-semibold text-ink">同花顺人气榜</h3>
        <span className="text-xs text-muted">
          按市场实时关注度排序{date ? ` · 截至 ${date}` : ""}
        </span>
      </div>
      <div className="divide-y divide-line/60">
        {q.isLoading ? (
          <Loading />
        ) : q.error ? (
          <ErrorState error={q.error} />
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted">暂无人气榜数据</div>
        ) : (
          rows.map((h) => <HotRow key={h.code} h={h} maxHot={maxHot} onPick={onPick} />)
        )}
      </div>
    </div>
  );
}
