import { useMemo, useState } from "react";
import { useMaDuration } from "../api/client";
import { Card, CardHeader } from "../components/Card";
import { KpiCard } from "../components/KpiCard";
import { IconClose } from "../components/Icons";
import { ErrorState, Loading } from "../components/States";
import { ExpandToggle } from "../components/ExpandToggle";
import { DurationHistogram } from "../charts/DurationHistogram";

const INITIAL_ROWS = 10;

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

  const drill = useMemo(() => {
    const samples = q.data?.samples ?? [];
    if (pick == null) return [];
    return samples
      .filter((s) => s.duration === pick)
      .sort((a, b) => {
        if (a.ongoing !== b.ongoing) return a.ongoing ? -1 : 1;
        return b.start_date.localeCompare(a.start_date);
      });
  }, [q.data, pick]);

  if (q.isLoading) return <Loading label="计算多头时长分布…" />;
  if (q.error) return <ErrorState error={q.error} />;

  const s = q.data!.summary;
  const shown = expanded ? drill : drill.slice(0, INITIAL_ROWS);

  const selectDuration = (d: number) => {
    setPick(d);
    setExpanded(false);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <KpiCard label="样本总数" value={s.total.toLocaleString("zh-CN")} tone="neutral" />
        <KpiCard label="中位时长" value={s.median == null ? "—" : `${s.median} 日`} tone="clay" />
        <KpiCard label="P90 时长" value={s.p90 == null ? "—" : `${s.p90} 日`} tone="neutral" />
        <KpiCard label="最长" value={s.max == null ? "—" : `${s.max} 日`} tone="neutral" />
        <KpiCard label="未结束" value={s.ongoing.toLocaleString("zh-CN")} tone="down" />
      </div>

      <Card>
        <CardHeader title="MA5 &gt; MA20 持续时长分布" subtitle="点击柱子查看该时长的个股明细" />
        <div className="px-2 pb-3">
          <DurationHistogram samples={q.data!.samples} onPick={selectDuration} />
        </div>
      </Card>

      {pick != null && (
        <Card>
          <CardHeader
            title={`持续 ${pick} 日的个股（${drill.length}）`}
            subtitle="未结束样本优先排列，点击名称跳转 K 线并聚焦该金叉区间"
            right={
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
            }
          />
          <div className="px-2 pb-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="px-3 py-2.5 font-medium">名称</th>
                    <th className="px-3 py-2.5 font-medium">代码</th>
                    <th className="px-3 py-2.5 font-medium">上穿日</th>
                    <th className="px-3 py-2.5 font-medium">结束日</th>
                    <th className="px-3 py-2.5 font-medium">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r, i) => (
                    <tr key={`${r.code}-${i}`} className="border-b border-line/60 transition hover:bg-panel2/70">
                      <td className="px-3 py-2.5">
                        <button
                          onClick={() => onOpenStock(r.code, { start: r.start_date, end: r.end_date }, pick!)}
                          className="min-h-[28px] font-medium text-ink underline-offset-2 hover:text-clay hover:underline"
                          title="查看个股（聚焦该金叉区间）"
                        >
                          {r.code_name ?? "—"}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 nums text-xs text-muted">{r.code}</td>
                      <td className="px-3 py-2.5 nums">{r.start_date}</td>
                      <td className="px-3 py-2.5 nums">{r.end_date}</td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${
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
          </div>
        </Card>
      )}
    </div>
  );
}
