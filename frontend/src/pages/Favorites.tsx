import { useEffect, useState } from "react";
import { useKline, useQuotes } from "../api/client";
import { FavoriteStar } from "../components/FavoriteStar";
import { Empty, ErrorState, Loading } from "../components/States";
import { KlineChart } from "../charts/KlineChart";
import { fmtPct, fmtPrice, signArrow, signClass } from "../lib/format";
import { useFavorites } from "../lib/favorites";

/** 我的收藏：Apple Stocks 风格主从分栏（左自选清单 + 右实时 K 线预览）。 */
export function Favorites({ onOpenStock }: { onOpenStock: (code: string) => void }) {
  const { favorites } = useFavorites();
  const codes = favorites.map((f) => f.code);
  const q = useQuotes(codes);
  const byCode = new Map((q.data ?? []).map((r) => [r.code, r]));
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    if (favorites.length > 0 && (!picked || !favorites.some((f) => f.code === picked))) {
      setPicked(favorites[0].code);
    }
  }, [favorites, picked]);

  const activeFav = favorites.find((f) => f.code === picked) ?? favorites[0] ?? null;
  const activeQuote = activeFav ? byCode.get(activeFav.code) : undefined;
  const kline = useKline(activeFav?.code ?? null);

  if (favorites.length === 0) {
    return (
      <Empty label="还没有收藏股票。可通过顶部搜索进入任意个股，点击名称旁的星标即可加入自选。" />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <span className="text-sm font-medium text-ink">自选清单 · 共 {favorites.length} 只</span>
        <span className="text-xs text-muted">按收藏时间排序 · 点选实时预览 K 线</span>
      </div>

      {q.isLoading ? (
        <Loading label="加载最新行情…" />
      ) : q.error ? (
        <ErrorState error={q.error} />
      ) : (
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-0 lg:divide-x lg:divide-line">
          {/* 左栏：自选股票列表 */}
          <div className="divide-y divide-line/60 lg:col-span-4 lg:max-h-[calc(100vh-11.5rem)] lg:overflow-y-auto lg:pr-5">
            {favorites.map((fav) => {
              const quote = byCode.get(fav.code);
              const name = quote?.code_name ?? fav.name;
              const selected = activeFav?.code === fav.code;
              const arrow = signArrow(quote?.pctChg ?? null);
              return (
                <div
                  key={fav.code}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selected}
                  onClick={() => setPicked(fav.code)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setPicked(fav.code);
                    }
                  }}
                  className={`grid min-h-[58px] cursor-pointer grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-2 py-2.5 transition ${
                    selected ? "bg-clay/10" : "hover:bg-panel2/75"
                  }`}
                >
                  <FavoriteStar code={fav.code} name={name} />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className={`truncate text-sm font-medium ${selected ? "text-clay" : "text-ink"}`}>
                        {name ?? fav.code}
                      </span>
                      <span className="nums shrink-0 text-xs text-muted">{fav.code}</span>
                    </div>
                    {quote?.date && <div className="mt-0.5 text-xs text-muted">{quote.date}</div>}
                  </div>
                  <div className="text-right">
                    <div className="nums text-sm font-medium text-ink">{fmtPrice(quote?.close ?? null)}</div>
                    <div className={`nums text-xs font-semibold ${signClass(quote?.pctChg ?? null)}`}>
                      {arrow && <span aria-hidden className="mr-0.5 text-[10px]">{arrow}</span>}
                      {fmtPct(quote?.pctChg ?? null)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 右栏：实时 K 线舞台 */}
          <div className="min-w-0 lg:sticky lg:top-16 lg:col-span-8 lg:self-start lg:pl-7">
            {activeFav && (
              <div key={activeFav.code} className="animate-view-in space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                  <div>
                    <div className="flex items-baseline gap-2.5">
                      <h3 className="text-xl font-semibold text-ink">
                        {activeQuote?.code_name ?? activeFav.name ?? activeFav.code}
                      </h3>
                      <span className="nums text-xs text-muted">{activeFav.code}</span>
                    </div>
                    <div className="mt-1 flex items-baseline gap-3 text-sm">
                      <span className="nums font-semibold text-ink">
                        {fmtPrice(activeQuote?.close ?? null)}
                      </span>
                      <span className={`nums font-semibold ${signClass(activeQuote?.pctChg ?? null)}`}>
                        {signArrow(activeQuote?.pctChg ?? null)} {fmtPct(activeQuote?.pctChg ?? null)}
                      </span>
                      {activeQuote?.date && (
                        <span className="nums text-xs text-muted">截至 {activeQuote.date}</span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => onOpenStock(activeFav.code)}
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
                    height={460}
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
