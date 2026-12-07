import { useCallback, useEffect, useRef, useState } from "react";
import { useKline, useVolatility } from "../api/client";
import { SearchBox } from "../components/SearchBox";
import { Card, CardHeader } from "../components/Card";
import { KpiCard } from "../components/KpiCard";
import { ErrorState, Loading } from "../components/States";
import { CompanyInfoPanel } from "../components/CompanyInfoPanel";
import { DividendPanel } from "../components/DividendPanel";
import { EarningsPanel } from "../components/EarningsPanel";
import { FundamentalPanel } from "../components/FundamentalPanel";
import { RangeStatsPanel } from "../components/RangeStatsPanel";
import { ValuationPanel } from "../components/ValuationPanel";
import { FullscreenOverlay } from "../components/FullscreenOverlay";
import { FavoriteStar } from "../components/FavoriteStar";
import { HotStocks } from "../components/HotStocks";
import { IconChevronLeft, IconDownload, IconExpand } from "../components/Icons";
import { KlineChart } from "../charts/KlineChart";
import { VolatilityChart } from "../charts/VolatilityChart";
import type { RangeStats } from "../lib/rangeStats";
import { fmtAmount, fmtPct, fmtPrice, fmtTurn } from "../lib/format";

interface Focus {
  start: string;
  end: string;
}

interface FundamentalFocus {
  dates: string[];
  requestId: number;
}

export function StockQuery({
  initialCode,
  focus,
  onPickCode,
  onBack,
  backLabel = "返回",
}: {
  initialCode?: string | null;
  focus?: Focus | null;
  onPickCode?: (code: string) => void;
  onBack?: () => void;
  backLabel?: string;
}) {
  const [code, setCode] = useState<string | null>(initialCode ?? null);
  const [rangeMode, setRangeMode] = useState(false);
  const [rangeStats, setRangeStats] = useState<RangeStats | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fundamentalFocus, setFundamentalFocus] = useState<FundamentalFocus | null>(null);
  const fundamentalRef = useRef<HTMLDivElement | null>(null);
  const focusRequestId = useRef(0);
  const kline = useKline(code);
  const vol = useVolatility(code);

  const pickStock = useCallback(
    (next: string) => {
      setCode(next);
      setRangeStats(null);
      setFundamentalFocus(null);
      onPickCode?.(next);
    },
    [onPickCode],
  );

  const pts = kline.data?.points ?? [];
  const last = pts.length ? pts[pts.length - 1] : null;
  const pubDates = kline.data?.pub_dates ?? [];

  const handleRange = useCallback((s: RangeStats | null) => setRangeStats(s), []);
  const handleDisclosureClick = useCallback((dates: string[]) => {
    setFullscreen(false);
    focusRequestId.current += 1;
    setFundamentalFocus({ dates, requestId: focusRequestId.current });
  }, []);

  useEffect(() => {
    if (!fundamentalFocus) return;
    const frame = window.requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      fundamentalRef.current?.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "center",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [fundamentalFocus]);

  const toggleRangeMode = () =>
    setRangeMode((m) => {
      const next = !m;
      if (!next) setRangeStats(null);
      return next;
    });

  return (
    <div className="space-y-6">
      {onBack && (
        <button
          onClick={onBack}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-1.5 text-sm font-medium text-clay transition hover:bg-clay/10"
        >
          <IconChevronLeft size={16} />
          <span>{backLabel}</span>
        </button>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox onPick={pickStock} />
        {kline.data && (
          <div className="flex items-center gap-1.5">
            <FavoriteStar code={kline.data.code} name={kline.data.code_name} />
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-semibold tracking-tight text-ink">
                {kline.data.code_name ?? kline.data.code}
              </span>
              <span className="nums text-sm text-muted">{kline.data.code}</span>
            </div>
          </div>
        )}
        <a
          href="/api/export/kline.parquet"
          download
          className="ml-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-panel px-3.5 py-2 text-sm font-medium text-clay shadow-soft transition hover:border-clay/50 hover:bg-clay/5 active:scale-[0.98]"
          title="导出数据库全部 K 线为 Parquet 文件"
        >
          <IconDownload size={15} />
          <span>下载全部数据</span>
        </a>
      </div>

      {!code && <HotStocks onPick={pickStock} />}

      {code && last && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <KpiCard label="最新价" value={fmtPrice(last.close)} tone="neutral" />
          <KpiCard
            label="涨跌幅"
            value={fmtPct(last.pctChg)}
            tone={(last.pctChg ?? 0) > 0 ? "up" : (last.pctChg ?? 0) < 0 ? "down" : "neutral"}
          />
          <KpiCard label="成交额" value={fmtAmount(last.amount)} tone="neutral" />
          <KpiCard label="换手率" value={fmtTurn(last.turn)} tone="clay" />
        </div>
      )}

      {code && <CompanyInfoPanel code={code} />}

      {code && (
        <Card>
          <CardHeader
            title="K 线"
            subtitle={
              rangeMode
                ? "拖动鼠标在 K 线上框选一个区间，查看区间统计"
                : focus
                ? `前复权 · 已聚焦 ${focus.start} ~ ${focus.end} 金叉区间`
                : `前复权 · MA5/10/20/60 · 成交量${pubDates.length ? " · 点击财报公布日虚线定位季度基本面" : ""}`
            }
            right={
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setFullscreen(true)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-line bg-panel2 px-3 py-1.5 text-xs font-medium text-ink transition hover:border-clay/50 hover:text-clay active:scale-[0.98]"
                  title="全屏查看（移动端可旋转横屏）"
                >
                  <IconExpand size={14} />
                  <span>全屏</span>
                </button>
                <button
                  onClick={toggleRangeMode}
                  aria-pressed={rangeMode}
                  className={`min-h-[34px] rounded-xl border px-3 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
                    rangeMode
                      ? "border-clay bg-clay/12 text-clay"
                      : "border-line bg-panel2 text-muted hover:text-ink"
                  }`}
                >
                  {rangeMode ? "退出框选" : "区间统计"}
                </button>
              </div>
            }
          />
          <div className="px-2 pb-3">
            {kline.isLoading ? <Loading /> : kline.error ? <div className="p-4"><ErrorState error={kline.error} /></div> : (
              <KlineChart
                points={pts}
                focus={focus}
                rangeMode={rangeMode}
                onRange={handleRange}
                onDisclosureClick={handleDisclosureClick}
                pubDates={pubDates}
              />
            )}
          </div>
        </Card>
      )}

      {code && rangeStats && (
        <RangeStatsPanel stats={rangeStats} onClose={() => setRangeStats(null)} />
      )}

      {code && (
        <div ref={fundamentalRef}>
          <FundamentalPanel code={code} focus={fundamentalFocus} />
        </div>
      )}
      {code && <ValuationPanel code={code} />}
      {code && <EarningsPanel code={code} />}
      {code && <DividendPanel code={code} />}

      {code && fullscreen && (
        <FullscreenOverlay onClose={() => setFullscreen(false)}>
          <div className="h-full">
            <KlineChart
              points={pts}
              focus={focus}
              rangeMode={rangeMode}
              onRange={handleRange}
              onDisclosureClick={handleDisclosureClick}
              height="100%"
              pubDates={pubDates}
            />
          </div>
        </FullscreenOverlay>
      )}

      {code && (
        <Card>
          <CardHeader title="20 日滚动波动率" subtitle="年化（日收益标准差 × √252）" />
          <div className="px-2 pb-3">
            {vol.isLoading ? <Loading /> : vol.error ? <div className="p-4"><ErrorState error={vol.error} /></div> : (
              <VolatilityChart points={vol.data ?? []} />
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
