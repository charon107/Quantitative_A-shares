import { useQuotes } from "../api/client";
import type { QuoteRow } from "../api/types";
import { Card, CardHeader } from "../components/Card";
import { FavoriteStar } from "../components/FavoriteStar";
import { Empty, ErrorState, Loading } from "../components/States";
import { fmtPct, fmtPrice, signArrow, signClass } from "../lib/format";
import { useFavorites, type Favorite } from "../lib/favorites";

function FavoriteRow({
  fav,
  quote,
  onPick,
}: {
  fav: Favorite;
  quote: QuoteRow | undefined;
  onPick: (code: string) => void;
}) {
  const name = quote?.code_name ?? fav.name;
  const arrow = signArrow(quote?.pctChg ?? null);
  return (
    <div
      onClick={() => onPick(fav.code)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPick(fav.code);
        }
      }}
      role="button"
      tabIndex={0}
      className="grid min-h-[56px] w-full cursor-pointer grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition hover:bg-panel2/80"
    >
      <FavoriteStar code={fav.code} name={name} />
      <div className="min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="truncate font-medium text-ink">{name ?? fav.code}</span>
          <span className="nums shrink-0 text-xs text-muted">{fav.code}</span>
        </div>
        {quote?.date && <div className="mt-0.5 text-xs text-muted">截至 {quote.date}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-4 pr-1">
        <span className="nums w-16 text-right text-sm text-ink">{fmtPrice(quote?.close ?? null)}</span>
        <span className={`nums flex w-20 items-center justify-end gap-0.5 text-sm font-medium ${signClass(quote?.pctChg ?? null)}`}>
          {arrow && <span aria-hidden className="text-[11px]">{arrow}</span>}
          <span>{fmtPct(quote?.pctChg ?? null)}</span>
        </span>
      </div>
    </div>
  );
}

/** 我的收藏：收藏股票列表（最新价/涨跌幅），点击直达个股 K线。 */
export function Favorites({ onOpenStock }: { onOpenStock: (code: string) => void }) {
  const { favorites } = useFavorites();
  const codes = favorites.map((f) => f.code);
  const q = useQuotes(codes);
  const byCode = new Map((q.data ?? []).map((r) => [r.code, r]));

  if (favorites.length === 0) {
    return (
      <Card>
        <CardHeader title="我的收藏" subtitle="收藏的股票会显示在这里" />
        <Empty label="还没有收藏股票。可通过顶部搜索进入任意个股，点击股票名称旁的星标即可加入收藏。" />
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader title="我的收藏" subtitle={`共 ${favorites.length} 只 · 按收藏时间排序`} />
      <div className="divide-y divide-line/50 px-2 pb-3">
        {q.isLoading ? (
          <Loading />
        ) : q.error ? (
          <div className="p-4">
            <ErrorState error={q.error} />
          </div>
        ) : (
          favorites.map((f) => <FavoriteRow key={f.code} fav={f} quote={byCode.get(f.code)} onPick={onOpenStock} />)
        )}
      </div>
    </Card>
  );
}
