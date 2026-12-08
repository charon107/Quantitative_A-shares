import { useCallback, useEffect, useRef, useState } from "react";
import { useCompanyInfo, useKline, useValuation, useVolatility } from "../api/client";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { SearchBox } from "../components/SearchBox";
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
import { IconChevronLeft, IconDownload, IconExpand, IconSidebar } from "../components/Icons";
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

const RESEARCH_TABS: { key: ResearchTab; label: string; hideOnInspectorOpen?: boolean }[] = [
  { key: "fundamental", label: "季度基本面" },
  { key: "valuation", label: "历史估值" },
  { key: "earnings", label: "业绩与分红" },
  { key: "volatility", label: "波动率" },
  { key: "profile", label: "公司档案", hideOnInspectorOpen: true },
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
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [researchTab, setResearchTab] = useState<ResearchTab>("fundamental");
  const [fundamentalFocus, setFundamentalFocus] = useState<FundamentalFocus | null>(null);
  const researchRef = useRef<HTMLDivElement | null>(null);
  const focusRequestId = useRef(0);

  const kline = useKline(code);
  const vol = useVolatility(code);
  const info = useCompanyInfo(code);
  const valuation = useValuation(code);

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
  const latestVal =
    valuation.data?.points && valuation.data.points.length
      ? valuation.data.points[valuation.data.points.length - 1]
      : null;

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

  // 未选股时：左右双栏搜索引导 + 无框同花顺人气热度流
  if (!code) {
    return (
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-4 lg:pt-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-ink">探索个股</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              输入代码或名称检索沪深主板个股，随时按{" "}
              <kbd className="rounded border border-line bg-panel2 px-1.5 py-0.5 text-xs text-ink">⌘K</kbd>{" "}
              全局直达，或从右侧实时人气榜点选查看。
            </p>
          </div>
          <SearchBox onPick={pickStock} />
          <div className="border-t border-line pt-4">
            <a
              href="/api/export/kline.parquet"
              download
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-panel px-3.5 py-1.5 text-xs font-medium text-clay transition hover:border-clay/50 hover:bg-clay/5 active:scale-[0.98]"
              title="导出数据库全部 K 线为 Parquet 文件"
            >
              <IconDownload size={14} />
              <span>下载全库 K 线（Parquet）</span>
            </a>
          </div>
        </div>
        <div className="lg:col-span-8 lg:border-l lg:border-line lg:pl-8">
          <HotStocks onPick={pickStock} />
        </div>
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
      {/* 顶部无框开放 Hero 报价头条 */}
      <section className={`-mx-4 border-b border-line px-4 pt-1 pb-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 ${washClass}`}>
        {onBack && (
          <button
            onClick={onBack}
            className="mb-2 inline-flex min-h-[30px] items-center gap-1 rounded-lg px-1 text-xs font-medium text-clay transition hover:bg-clay/10"
          >
            <IconChevronLeft size={15} />
            <span>{backLabel}</span>
          </button>
        )}

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-2">
            {kline.data && (
              <div className="mt-0.5">
                <FavoriteStar code={kline.data.code} name={kline.data.code_name} />
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                  {kline.data?.code_name ?? code}
                </h2>
                <span className="nums text-sm text-muted">{code}</span>
                {kline.data?.is_realtime && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                    <span>实时</span>
                    {kline.data.quote_time && <span className="nums">{kline.data.quote_time}</span>}
                  </span>
                )}
                {c?.industry && (
                  <span className="rounded-md bg-panel2 px-2 py-0.5 text-xs font-medium text-ink/85">
                    {c.industry}
                  </span>
                )}
                {c?.market && (
                  <span className="text-xs text-muted">
                    {c.market}
                    {c.area ? ` · ${c.area}` : ""}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFullscreen(true)}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 py-1 text-xs font-medium text-ink transition hover:border-clay/50 hover:text-clay active:scale-[0.98]"
            >
              <IconExpand size={14} />
              <span>全屏</span>
            </button>
            <button
              onClick={toggleRangeMode}
              aria-pressed={rangeMode}
              className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-medium transition active:scale-[0.98] ${
                rangeMode
                  ? "border-clay bg-clay/12 text-clay"
                  : "border-line bg-panel text-muted hover:text-ink"
              }`}
            >
              {rangeMode ? "退出框选" : "区间统计"}
            </button>
            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              aria-pressed={inspectorOpen}
              title={inspectorOpen ? "隐藏右侧档案检查器" : "显示右侧档案检查器"}
              className={`hidden min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition xl:inline-flex ${
                inspectorOpen
                  ? "border-clay/50 bg-clay/10 text-clay"
                  : "border-line bg-panel text-muted hover:text-ink"
              }`}
            >
              <IconSidebar size={14} className="rotate-180" />
              <span>档案栏</span>
            </button>
            <a
              href="/api/export/kline.parquet"
              download
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 py-1 text-xs font-medium text-muted transition hover:border-clay/50 hover:text-clay"
              title="导出数据库全部 K 线为 Parquet 文件"
            >
              <IconDownload size={14} />
              <span className="hidden sm:inline">导出</span>
            </a>
          </div>
        </div>

        {/* 主价格与细线分隔行情带 */}
        {last && (
          <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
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

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line/70 pt-3 sm:border-t-0 sm:pt-0">
              <InlineStat label="开盘" value={fmtPrice(last.open)} />
              <InlineStat label="最高" value={fmtPrice(last.high)} className="text-up" />
              <InlineStat label="最低" value={fmtPrice(last.low)} className="text-down" />
              <InlineStat label="成交额" value={fmtAmount(last.amount)} />
              <InlineStat label="换手率" value={fmtTurn(last.turn)} className="text-clay" />
            </div>
          </div>
        )}
      </section>

      {/* 主研究台 + 宽屏右侧可折叠 Inspector 档案检查器 */}
      <div
        className={
          inspectorOpen
            ? "grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start"
            : "space-y-8"
        }
      >
        {/* 左侧主舞台：无框 K 线 + 下划线式深度研究 Tab */}
        <div className="min-w-0 space-y-6">
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>
                {rangeMode
                  ? "拖动鼠标在 K 线上框选区间，实时计算区间统计"
                  : focus
                    ? `前复权 · 已聚焦 ${focus.start} ~ ${focus.end} 金叉区间`
                    : `前复权日线 · MA5 / 10 / 20 / 60 · 成交量${pubDates.length ? " · 点击财报虚线直达季度基本面" : ""}`}
              </span>
            </div>
            {kline.isLoading ? (
              <Loading label="加载 K 线行情…" />
            ) : kline.error ? (
              <ErrorState error={kline.error} />
            ) : (
              <KlineChart
                points={pts}
                focus={focus}
                rangeMode={rangeMode}
                onRange={handleRange}
                onDisclosureClick={handleDisclosureClick}
                pubDates={pubDates}
                height={480}
              />
            )}
          </div>

          {rangeStats && (
            <div className="animate-view-in">
              <RangeStatsPanel stats={rangeStats} onClose={() => setRangeStats(null)} />
            </div>
          )}

          {/* 下划线式页内研究导航（去胶囊套壳） */}
          <section ref={researchRef} className="pt-2">
            <div
              role="tablist"
              aria-label="个股研究模块"
              className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line"
            >
              {RESEARCH_TABS.map((t) => {
                const active = researchTab === t.key;
                return (
                  <button
                    key={t.key}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setResearchTab(t.key)}
                    className={`relative min-h-[40px] whitespace-nowrap px-3.5 py-2 text-sm font-medium transition ${
                      t.hideOnInspectorOpen && inspectorOpen ? "xl:hidden" : ""
                    } ${active ? "text-clay" : "text-muted hover:text-ink"}`}
                  >
                    {t.label}
                    {active && (
                      <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-clay" />
                    )}
                  </button>
                );
              })}
            </div>

            <div key={researchTab} className="animate-view-in pt-5">
              {researchTab === "fundamental" && (
                <FundamentalPanel code={code} focus={fundamentalFocus} />
              )}
              {researchTab === "valuation" && <ValuationPanel code={code} />}
              {researchTab === "earnings" && (
                <div className="space-y-8">
                  <EarningsPanel code={code} />
                  <div className="border-t border-line pt-6">
                    <DividendPanel code={code} />
                  </div>
                </div>
              )}
              {researchTab === "volatility" && (
                <div>
                  <p className="mb-2 text-xs text-muted">20 日滚动年化波动率（日收益标准差 × √252）</p>
                  {vol.isLoading ? (
                    <Loading />
                  ) : vol.error ? (
                    <ErrorState error={vol.error} />
                  ) : (
                    <VolatilityChart points={vol.data ?? []} height={300} />
                  )}
                </div>
              )}
              {researchTab === "profile" && <CompanyInfoPanel code={code} />}
            </div>
          </section>
        </div>

        {/* 右侧粘性 Inspector 检查器（宽屏常驻：最新估值快照 + 公司档案） */}
        {inspectorOpen && (
          <aside className="hidden space-y-6 border-l border-line pl-6 xl:sticky xl:top-16 xl:block xl:max-h-[calc(100vh-5rem)] xl:overflow-y-auto">
            <div>
              <div className="mb-2.5 flex items-baseline justify-between">
                <h3 className="text-xs font-semibold tracking-wide text-muted">估值快照</h3>
                {latestVal?.date && <span className="nums text-xs text-muted">{latestVal.date}</span>}
              </div>
              {latestVal ? (
                <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-b border-line pb-5">
                  <InlineStat
                    label="PE (TTM)"
                    value={latestVal.pe_ttm == null ? "—" : latestVal.pe_ttm.toFixed(2)}
                  />
                  <InlineStat
                    label="PB"
                    value={latestVal.pb == null ? "—" : latestVal.pb.toFixed(2)}
                  />
                  <InlineStat
                    label="总市值"
                    value={
                      latestVal.total_mv == null
                        ? "—"
                        : `${(latestVal.total_mv / 1e4).toFixed(1)} 亿`
                    }
                  />
                  <InlineStat
                    label="股息率(TTM)"
                    value={latestVal.dv_ttm == null ? "—" : `${latestVal.dv_ttm.toFixed(2)}%`}
                    className="text-clay"
                  />
                </div>
              ) : (
                <p className="border-b border-line pb-4 text-xs text-muted">暂无最新估值数据</p>
              )}
            </div>

            <div>
              <h3 className="mb-3 text-xs font-semibold tracking-wide text-muted">公司档案</h3>
              <CompanyInfoPanel code={code} compact />
            </div>
          </aside>
        )}
      </div>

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
