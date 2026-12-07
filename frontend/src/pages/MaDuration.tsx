import { useState } from "react";
import { useMaDuration, useMaDurationSamples } from "../api/client";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { IconClose } from "../components/Icons";
import { Empty, ErrorState, Loading } from "../components/States";
import { ExpandToggle } from "../components/ExpandToggle";
import { DurationHistogram } from "../charts/DurationHistogram";

const INITIAL_ROWS = 12;

export function MaDuration({
  initialPick,
  onClearPick,
  onOpenStock,
}: {
  initialPick?: number | null;
  onClearPick?: () => void;
  onOpenStock: (code: string, focus: { start: string; end: string }, pick: number) => void;
}) {
  const q = useMaDuration();
  const [pick, setPick] = useState<number | null>(initialPick ?? null);
  const [expanded, setExpanded] = useState(false);
  const drillQ = useMaDurationSamples(pick);

  if (q.isLoading) return <Loading label="加载多头时长分布…" />;
  if (q.error) return <ErrorState error={q.error} />;

  const s = q.data!.summary;
  const buckets = q.data!.buckets ?? [];
  const drill = drillQ.data ?? [];
  const pickedBucket = pick != null ? buckets.find((b) => b.duration === pick) : null;
  const pickedCount = pickedBucket ? pickedBucket.closed + pickedBucket.ongoing : drill.length;
  const shown = expanded ? drill : drill.slice(0, INITIAL_ROWS);

  const selectDuration = (d: number) => {
    setPick(d);
    setExpanded(false);
  };

  return (
    <div className="space-y-8">
      {/* 无框横向指标带（1px 细竖线分隔） */}
      <section className="grid grid-cols-2 gap-y-4 border-b border-line pb-6 md:grid-cols-5 md:divide-x md:divide-line">
        <MetricItem
          label="样本总数"
          value={<AnimatedNumber value={s.total} format={(v) => Math.round(v).toLocaleString("zh-CN")} />}
        />
        <MetricItem
          label="中位持续时长"
          value={s.median == null ? "—" : `${s.median} 日`}
          valueClass="text-clay"
          padded
        />
        <MetricItem label="P90 时长" value={s.p90 == null ? "—" : `${s.p90} 日`} padded />
        <MetricItem
          label="最长纪录"
          value={
            s.max == null ? (
              "—"
            ) : (
              <button
                type="button"
                onClick={() => selectDuration(s.max!)}
                className="underline-offset-4 transition hover:text-clay hover:underline"
                title="点击查看最长纪录个股明细"
              >
                {s.max} 日
              </button>
            )
          }
          padded
        />
        <MetricItem
          label="当前未结束"
          value={<AnimatedNumber value={s.ongoing} format={(v) => Math.round(v).toLocaleString("zh-CN")} />}
          valueClass="text-amber"
          padded
        />
      </section>

      {/* 全宽分布直方图舞台 */}
      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">MA5 &gt; MA20 持续时长分布</h2>
            <p className="mt-0.5 text-xs text-muted">
              点击图表任意列（含右侧尾部空白区域）即可在下方展开该持续天数的个股明细
            </p>
          </div>
          {pick != null && (
            <span className="rounded-md bg-clay/10 px-2.5 py-1 text-xs font-medium text-clay">
              已选：持续 {pick} 日（{pickedCount} 条）
            </span>
          )}
        </div>
        <DurationHistogram
          buckets={buckets}
          selectedDuration={pick}
          onPick={selectDuration}
          height={380}
        />
      </section>

      {pick != null && (
        <section className="animate-view-in border-t border-line pt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-ink">
                持续 {pick} 日的个股（{pickedCount}）
              </h3>
              <p className="mt-0.5 text-xs text-muted">未结束样本优先排列，点击名称跳转 K 线并聚焦该金叉区间</p>
            </div>
            <button
              onClick={() => {
                setPick(null);
                onClearPick?.();
              }}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-line bg-panel px-2.5 py-1 text-xs font-medium text-muted transition hover:text-ink"
            >
              <IconClose size={13} />
              <span>收起</span>
            </button>
          </div>

          {drillQ.isLoading ? (
            <Loading label={`加载持续 ${pick} 日的个股明细…`} />
          ) : drillQ.error ? (
            <ErrorState error={drillQ.error} />
          ) : drill.length === 0 ? (
            <Empty label={`持续 ${pick} 日暂无个股样本`} />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-muted">
                      <th className="py-2.5 pr-3 font-medium">名称</th>
                      <th className="px-3 py-2.5 font-medium">代码</th>
                      <th className="px-3 py-2.5 font-medium">上穿日</th>
                      <th className="px-3 py-2.5 font-medium">结束日</th>
                      <th className="py-2.5 pl-3 font-medium">状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r, i) => (
                      <tr key={`${r.code}-${i}`} className="border-b border-line/60 transition hover:bg-panel2/70">
                        <td className="py-2.5 pr-3">
                          <button
                            onClick={() => onOpenStock(r.code, { start: r.start_date, end: r.end_date }, pick)}
                            className="min-h-[28px] font-medium text-ink underline-offset-2 hover:text-clay hover:underline"
                            title="查看个股（聚焦该金叉区间）"
                          >
                            {r.code_name ?? "—"}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 nums text-xs text-muted">{r.code}</td>
                        <td className="px-3 py-2.5 nums">{r.start_date}</td>
                        <td className="px-3 py-2.5 nums">{r.end_date}</td>
                        <td className="py-2.5 pl-3">
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${
                              r.ongoing ? "bg-amber/15 text-amber" : "bg-up/12 text-up"
                            }`}
                          >
                            {r.ongoing ? "未结束" : "已结束"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ExpandToggle
                expanded={expanded}
                hiddenCount={drill.length - INITIAL_ROWS}
                onToggle={() => setExpanded((v) => !v)}
              />
            </>
          )}
        </section>
      )}
    </div>
  );
}

function MetricItem({
  label,
  value,
  valueClass = "text-ink",
  padded = false,
}: {
  label: string;
  value: React.ReactNode;
  valueClass?: string;
  padded?: boolean;
}) {
  return (
    <div className={padded ? "md:pl-6" : ""}>
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tracking-tight nums sm:text-3xl ${valueClass}`}>
        {value}
      </div>
    </div>
  );
}
