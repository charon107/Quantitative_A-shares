import { useValuation } from "../api/client";
import { Empty, Loading } from "./States";
import { ValuationChart } from "../charts/ValuationChart";

export function ValuationPanel({ code }: { code: string }) {
  const q = useValuation(code);

  if (q.isLoading) return <Loading label="加载历史估值…" />;
  if (q.error || !q.data || q.data.points.length === 0) {
    return <Empty label="该股票暂无历史估值数据" />;
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">PE(TTM) / PB · 总市值（亿元）/ 股息率(TTM) · 日频走势</p>
      <ValuationChart points={q.data.points} />
    </div>
  );
}
