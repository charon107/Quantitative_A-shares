// 数据状态页：全宽系统监控与自动化数据管道控制台（无局部左缩，充分利用大屏画布）
import type { ReactNode } from "react";
import { useEarningsCalendarDates, useStatus } from "../api/client";
import { IconCheck } from "../components/Icons";
import { ErrorState, Loading } from "../components/States";
import { fmtInt } from "../lib/format";

const PIPELINES = [
  {
    name: "盘后日线入库",
    schedule: "每个交易日 18:15 CST",
    detail: "拉取沪深主板日线行情、成交额、换手率与热点榜，原子替换 DuckDB 并预热 Redis。",
  },
  {
    name: "财报日历每日增量",
    schedule: "每日 19:32 CST（全年）",
    detail: "按公告日增量抓取当日业绩预告与正式财报；1-2 月及 7-8 月额外开启业绩快报扫描。",
  },
  {
    name: "全量财务与选股重算",
    schedule: "5 / 9 / 11 月 5 日 09:23 CST",
    detail: "财报季结束后全量校验三张报表、分红与快报，同步重算逐年基本面选股池与退市清理。",
  },
  {
    name: "模拟盘盘后撮合",
    schedule: "日线入库完成后自动触发",
    detail: "按最新交易日收盘价撮合所有待成交委托，更新账户净值曲线与持仓浮盈。",
  },
];

function calcSpanYears(start: string | null | undefined, end: string | null | undefined): string | null {
  if (!start || !end) return null;
  const s = Date.parse(start);
  const e = Date.parse(end);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return null;
  const years = (e - s) / (365.25 * 86400 * 1000);
  return years.toFixed(1);
}

export function Status() {
  const q = useStatus();
  const earningsDates = useEarningsCalendarDates(null);

  if (q.isLoading) return <Loading label="加载系统与数据状态…" />;
  if (q.error) return <ErrorState error={q.error} />;
  const s = q.data!;

  const avgDaysPerStock = s.n_codes > 0 ? Math.round(s.n_rows / s.n_codes) : null;
  const spanYears = calcSpanYears(s.start_date, s.latest_date);
  const latestEarningsDate = earningsDates.data?.latest_date ?? null;

  return (
    <div className="space-y-10">
      {/* 顶部运行健康状态条 */}
      <section className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div className="flex items-center gap-3">
          <span className="relative flex h-2.5 w-2.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </span>
          <div>
            <div className="text-base font-semibold text-ink">数据引擎运行正常</div>
            <div className="text-xs text-muted">
              DuckDB 本地列式存储 · GitHub Actions 盘后自动同步 · 原子切换零停机
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {s.redis_available ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-clay/12 px-3 py-1 font-medium text-clay">
              <IconCheck size={13} />
              <span>Redis L2 缓存已连接</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-panel2 px-3 py-1 font-medium text-muted">
              Redis L2 未启用（直连计算）
            </span>
          )}
          <span className="nums rounded-full bg-panel2 px-3 py-1 text-muted">
            数据跨度 {s.start_date} → {s.latest_date ?? "—"}
          </span>
        </div>
      </section>

      {/* 全宽 4 列核心指标带 */}
      <section className="grid grid-cols-2 gap-y-6 border-b border-line pb-8 lg:grid-cols-4 lg:divide-x lg:divide-line">
        <div className="pr-4">
          <div className="text-xs font-medium text-muted">最新交易日</div>
          <div className="mt-1.5 text-2xl font-semibold tracking-tight nums text-clay sm:text-3xl">
            {s.latest_date ?? "—"}
          </div>
          <div className="mt-1 text-xs text-muted">最新日线收盘已入库</div>
        </div>
        <div className="lg:px-8">
          <div className="text-xs font-medium text-muted">覆盖股票数</div>
          <div className="mt-1.5 text-2xl font-semibold tracking-tight nums text-ink sm:text-3xl">
            {fmtInt(s.n_codes)}
          </div>
          <div className="mt-1 text-xs text-muted">沪深主板（sh.60 / sz.00）</div>
        </div>
        <div className="pr-4 lg:px-8">
          <div className="text-xs font-medium text-muted">K 线总行数</div>
          <div className="mt-1.5 text-2xl font-semibold tracking-tight nums text-ink sm:text-3xl">
            {fmtInt(s.n_rows)}
          </div>
          <div className="mt-1 text-xs text-muted">
            {avgDaysPerStock ? `均值约 ${fmtInt(avgDaysPerStock)} 交易日 / 股` : "日频前复权历史"}
          </div>
        </div>
        <div className="lg:pl-8">
          <div className="text-xs font-medium text-muted">统计起始日</div>
          <div className="mt-1.5 text-2xl font-semibold tracking-tight nums text-ink sm:text-3xl">
            {s.start_date}
          </div>
          <div className="mt-1 text-xs text-muted">
            {spanYears ? `累计跨越 ${spanYears} 年完整历史` : "长周期前复权序列"}
          </div>
        </div>
      </section>

      {/* 主体双栏：左 7 列存储与系统诊断 + 右 5 列自动化管道时间线 */}
      <section className="grid gap-10 lg:grid-cols-12 lg:gap-0 lg:divide-x lg:divide-line">
        <div className="lg:col-span-7 lg:pr-10">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-ink">系统与存储诊断</h2>
            <span className="text-xs text-muted">运行时实测配置</span>
          </div>
          <div className="divide-y divide-line border-y border-line text-sm">
            <Row label="主数据引擎" value="DuckDB（服务器本地列式存储，只读并发查询）" />
            <Row
              label="Redis L2 缓存"
              value={
                s.redis_available ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-clay/12 px-2.5 py-0.5 text-xs font-medium text-clay">
                    <IconCheck size={13} />
                    <span>已连接</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-panel2 px-2.5 py-0.5 text-xs font-medium text-muted">
                    未启用（实时计算）
                  </span>
                )
              }
            />
            <Row
              label="财报日历最新公告日"
              value={
                <span className="nums">
                  {earningsDates.isLoading ? "查询中…" : latestEarningsDate ?? "—"}
                </span>
              }
            />
            <Row label="复权方式" value="前复权日线（分红送股自动重算）" />
            <Row label="市场覆盖" value="沪深主板全部股票（sh.60 / sz.00）" />
            <Row label="落盘更新机制" value="临时库校验后原子替换（零读取中断）" />
          </div>
        </div>

        <div className="lg:col-span-5 lg:pl-10">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-ink">自动化更新管道</h2>
            <span className="text-xs text-muted">GitHub Actions</span>
          </div>
          <ol className="relative space-y-6 border-l border-line pl-6">
            {PIPELINES.map((step) => (
              <li key={step.name} className="relative">
                <span
                  aria-hidden
                  className="absolute -left-[29px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-clay bg-canvas"
                />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-ink">{step.name}</span>
                  <span className="nums text-xs text-clay">{step.schedule}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium text-ink">{value}</span>
    </div>
  );
}
