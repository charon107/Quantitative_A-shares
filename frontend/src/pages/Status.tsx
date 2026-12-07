import type { ReactNode } from "react";
import { useStatus } from "../api/client";
import { IconCheck } from "../components/Icons";
import { ErrorState, Loading } from "../components/States";
import { fmtInt } from "../lib/format";

export function Status() {
  const q = useStatus();
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} />;
  const s = q.data!;

  return (
    <div className="max-w-4xl space-y-8">
      {/* 无框横向关键指标带 */}
      <section className="grid grid-cols-2 gap-y-4 border-b border-line pb-6 md:grid-cols-4 md:divide-x md:divide-line">
        <div>
          <div className="text-xs font-medium text-muted">最新交易日</div>
          <div className="mt-1 text-2xl font-semibold nums text-clay sm:text-3xl">
            {s.latest_date ?? "—"}
          </div>
        </div>
        <div className="md:pl-6">
          <div className="text-xs font-medium text-muted">覆盖股票数</div>
          <div className="mt-1 text-2xl font-semibold nums text-ink sm:text-3xl">
            {fmtInt(s.n_codes)}
          </div>
        </div>
        <div className="md:pl-6">
          <div className="text-xs font-medium text-muted">K 线总行数</div>
          <div className="mt-1 text-2xl font-semibold nums text-ink sm:text-3xl">
            {fmtInt(s.n_rows)}
          </div>
        </div>
        <div className="md:pl-6">
          <div className="text-xs font-medium text-muted">统计起始</div>
          <div className="mt-1 text-2xl font-semibold nums text-ink sm:text-3xl">
            {s.start_date}
          </div>
        </div>
      </section>

      {/* 无框细线运行诊断列表 */}
      <section>
        <h2 className="mb-3 text-base font-semibold text-ink">系统与存储状态</h2>
        <div className="divide-y divide-line border-y border-line text-sm">
          <Row label="主数据源" value="DuckDB（服务器本地列式存储）" />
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
          <Row label="复权方式" value="前复权日线（分红送股自动重算）" />
          <Row label="市场覆盖" value="沪深主板全部股票（sh.60 / sz.00）" />
        </div>
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <span className="text-muted">{label}</span>
      <span className="font-medium text-ink">{value}</span>
    </div>
  );
}
