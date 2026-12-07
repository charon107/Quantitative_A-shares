import { useCallback, useEffect, useRef, useState } from "react";
import { useCompanyInfo, useKline, useVolatility } from "../api/client";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { SearchBox } from "../components/SearchBox";
import { Card, CardHeader } from "../components/Card";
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
import { fmtAmount, fmtPct, fmtPrice, fmtTurn, signArrow } from "../lib/format";

interface Focus {
  start: string;
  end: string;
}

interface FundamentalFocus {
  dates: string[];
  requestId: number;
}

type ResearchTab = "fundamental" | "valuation" | "earnings" | "volatility" | "profile";

const RESEARCH_TABS: { key: ResearchTab; label: string }[] = [
  { key: "fundamental", label: "季度基本面" },
  { key: "valuation", label: "历史估值" },
  { key: "earnings", label: "业绩与分红" },
  { key: "volatility", label: "波动率" },
  { key: "profile", label: "公司档案" },
];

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
  const [researchTab, setResearchTab] = useState<ResearchTab>("fundamental");
  const [fundamentalFocus, setFundamentalFocus] = useState<FundamentalFocus | null>(null);
  const researchRef = useRef<HTMLDivElement | null>(null);
  const focusRequestId = useRef(0);

  const kline = useKline(code);
  const vol = useVolatility(code);
  const info = useCompanyInfo(code);

  const pickStock = useCallback(
    (next: string) => {
      setCode(next);
      setRangeStats(null);
      setFundamentalFocus(null);
      setResearchTab("fundamental");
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
    setResearchTab("fundamental");
    focusRequestId.current += 1;
    setFundamentalFocus({ dates, requestId: focusRequestId.current });
  }, []);

  useEffect(() => {
    if (!fundamentalFocus) return;
    const frame = window.requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      researchRef.current?.scrollIntoView({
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

  // 未选股时：简洁搜索入口 + 同花顺人气榜
  if (!code) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <SearchBox onPick={pickStock} />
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
        <HotStocks onPick={pickStock} />
      </div>
    );
  }

  const pctVal = last?.pctChg ?? null;
  const arrow = signArrow(pctVal);
  const washClass =
    pctVal == null || pctVal === 0
      ? "hero-wash-neutral"
      : pctVal > 0
        ? "hero-wash-up"
        : "hero-wash-down";

  const c = info.data;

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

      {/* 一体化 Hero 报价条 + 首屏 K 线舞台（消除分散 KPI 方块与公司信息霸屏） */}
      <section className={`surface-section overflow-hidden ${washClass}`}>
        <div className="p-5 sm:p-6">
          {/* 顶部：股票名称、代码、行业标签与操作组 */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-2">
              {kline.data && (
                <div className="mt-0.5">
                  <FavoriteStar code={kline.data.code} name={kline.data.code_name} />
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
                    {kline.data?.code_name ?? code}
                  </h2>
                  <span className="nums text-sm text-muted">{code}</span>
                </div>
                {c && (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    {c.industry && (
                      <span className="rounded-md bg-panel2 px-2 py-0.5 font-medium text-ink/85">
                        {c.industry}
                      </span>
                    )}
                    {c.market && (
                      <span className="rounded-md bg-panel2 px-2 py-0.5">{c.market}</span>
                    )}
                    {c.area && <span>{c.area}</span>}
                    {c.list_date && <span className="nums">· 上市 {c.list_date}</span>}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setFullscreen(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-line bg-panel px-3 py-1.5 text-xs font-medium text-ink transition hover:border-clay/50 hover:text-clay active:scale-[0.98]"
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
                    : "border-line bg-panel text-muted hover:text-ink"
                }`}
              >
                {rangeMode ? "退出框选" : "区间统计"}
              </button>
              <a
                href="/api/export/kline.parquet"
                download
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted transition hover:border-clay/50 hover:text-clay active:scale-[0.98]"
                title="导出数据库全部 K 线为 Parquet 文件"
              >
                <IconDownload size={14} />
                <span className="hidden sm:inline">导出 Parquet</span>
              </a>
            </div>
          </div>

          {/* 核心价格与细线分隔行情带 */}
          {last && (
            <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
              <div className="flex flex-wrap items-baseline gap-3">
                <AnimatedNumber
                  value={last.close}
                  format={(v) => v.toFixed(2)}
                  className="text-4xl font-semibold tracking-tight text-ink sm:text-[44px]"
                />
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold nums ${
                    pctVal == null || pctVal === 0
                      ? "bg-panel2 text-muted"
                      : pctVal > 0
                        ? "bg-up/12 text-up"
                        : "bg-down/12 text-down"
                  }`}
                >
                  {arrow && <span aria-hidden className="text-xs">{arrow}</span>}
                  <AnimatedNumber value={pctVal} format={(v) => fmtPct(v)} />
                </span>
                <span className="nums text-xs text-muted">{last.date} 收盘</span>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line/60 pt-3 sm:border-t-0 sm:pt-0">
                <InlineStat label="开盘" value={fmtPrice(last.open)} />
                <InlineStat label="最高" value={fmtPrice(last.high)} className="text-up" />
                <InlineStat label="最低" value={fmtPrice(last.low)} className="text-down" />
                <InlineStat label="成交额" value={fmtAmount(last.amount)} />
                <InlineStat label="换手率" value={fmtTurn(last.turn)} className="text-clay" />
              </div>
            </div>
          )}
        </div>

        {/* 无缝衔接的 K 线主舞台 */}
        <div className="border-t border-line/70 px-3 pt-3 pb-3 sm:px-4">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-muted">
            <span>
              {rangeMode
                ? "拖动鼠标在 K 线上框选区间，实时计算区间统计"
                : focus
                  ? `前复权 · 已聚焦 ${focus.start} ~ ${focus.end} 金叉区间`
                  : `前复权日线 · MA5 / 10 / 20 / 60 · 成交量${pubDates.length ? " · 点击财报虚线直达对应季度" : ""}`}
            </span>
          </div>
          {kline.isLoading ? (
            <Loading label="加载 K 线行情…" />
          ) : kline.error ? (
            <div className="p-4">
              <ErrorState error={kline.error} />
            </div>
          ) : (
            <KlineChart
              points={pts}
              focus={focus}
              rangeMode={rangeMode}
              onRange={handleRange}
              onDisclosureClick={handleDisclosureClick}
              pubDates={pubDates}
              height={470}
            />
          )}
        </div>
      </section>

      {rangeStats && (
        <div className="animate-view-in">
          <RangeStatsPanel stats={rangeStats} onClose={() => setRangeStats(null)} />
        </div>
      )}

      {/* 分段式深度研究区（按需切换，消除超长卡片堆叠） */}
      <section ref={researchRef} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="个股研究模块"
            className="inline-flex max-w-full overflow-x-auto rounded-xl border border-line bg-panel2 p-1"
          >
            {RESEARCH_TABS.map((t) => {
              const active = researchTab === t.key;
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setResearchTab(t.key)}
                  className={`min-h-[34px] whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
                    active ? "bg-panel text-clay shadow-soft" : "text-muted hover:text-ink"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          <span className="text-xs text-muted">按模块切换查看财务、估值与公司档案</span>
        </div>

        <div key={researchTab} className="animate-view-in">
          {researchTab === "fundamental" && (
            <FundamentalPanel code={code} focus={fundamentalFocus} />
          )}
          {researchTab === "valuation" && <ValuationPanel code={code} />}
          {researchTab === "earnings" && (
            <div className="space-y-5">
              <EarningsPanel code={code} />
              <DividendPanel code={code} />
            </div>
          )}
          {researchTab === "volatility" && (
            <Card>
              <CardHeader title="20 日滚动波动率" subtitle="年化（日收益标准差 × √252）" />
              <div className="px-2 pb-3">
                {vol.isLoading ? (
                  <Loading />
                ) : vol.error ? (
                  <div className="p-4">
                    <ErrorState error={vol.error} />
                  </div>
                ) : (
                  <VolatilityChart points={vol.data ?? []} height={300} />
                )}
              </div>
            </Card>
          )}
          {researchTab === "profile" && <CompanyInfoPanel code={code} />}
        </div>
      </section>

      {fullscreen && (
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
    </div>
  );
}

function InlineStat({
  label,
  value,
  className = "text-ink",
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div>
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-0.5 text-sm font-semibold nums ${className}`}>{value}</div>
    </div>
  );
}
