import { useState } from "react";
import {
  useBreadth,
  useBreadthSeries,
  useEqualWeightIndex,
  useShanghaiEqualWeightIndex,
} from "../api/client";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { RangeTabs, type RangeKey } from "../components/RangeTabs";
import { ErrorState, Loading } from "../components/States";
import { IndexLineChart } from "../charts/IndexLineChart";
import { AdvanceDeclineChart } from "../charts/AdvanceDeclineChart";
import { DayMoversPanel } from "../components/DayMoversPanel";
import { fmtInt, fmtPct, signArrow, signClass } from "../lib/format";
import { useSliceByRange } from "../lib/useSliceByRange";
import { useChartTheme } from "../theme/echarts";

const START = "2025-01-01";

export function Overview({ onOpenStock }: { onOpenStock: (code: string) => void }) {
  const { C } = useChartTheme();
  const breadth = useBreadth();
  const ewi = useEqualWeightIndex(START);
  const shewi = useShanghaiEqualWeightIndex(START);
  const series = useBreadthSeries();
  const [indexRange, setIndexRange] = useState<RangeKey>("3M");
  const [adRange, setAdRange] = useState<RangeKey>("3M");
  const [pickedDate, setPickedDate] = useState<string | null>(null);

  const ewiPoints = useSliceByRange(ewi.data, indexRange);
  const shewiPoints = useSliceByRange(shewi.data, indexRange);
  const adPoints = useSliceByRange(series.data, adRange);

  const b = breadth.data;
  const total = (b?.up ?? 0) + (b?.down ?? 0) + (b?.flat ?? 0);
  const upPct = total > 0 ? ((b?.up ?? 0) / total) * 100 : 0;
  const flatPct = total > 0 ? ((b?.flat ?? 0) / total) * 100 : 0;
  const downPct = total > 0 ? ((b?.down ?? 0) / total) * 100 : 0;

  const latest = series.data && series.data.length ? series.data[series.data.length - 1] : null;
  const lastEwi = ewiPoints.length ? ewiPoints[ewiPoints.length - 1]?.value : null;
  const lastShewi = shewiPoints.length ? shewiPoints[shewiPoints.length - 1]?.value : null;

  const ratioVal = b?.ratio ?? null;
  const mood =
    ratioVal == null
      ? { label: "市场脉搏", tone: "neutral" as const, wash: "hero-wash-neutral" }
      : ratioVal >= 1.25
        ? { label: "多头占优", tone: "up" as const, wash: "hero-wash-up" }
        : ratioVal <= 0.8
          ? { label: "空头承压", tone: "down" as const, wash: "hero-wash-down" }
          : { label: "多空均衡", tone: "neutral" as const, wash: "hero-wash-neutral" };

  return (
    <div className="space-y-6">
      {/* 统一的市场脉搏 Hero 画布（替代 4 个分散 KPI 方块） */}
      <section
        aria-label="市场宽度与核心指数概览"
        className={`surface-section overflow-hidden ${mood.wash}`}
      >
        {breadth.isLoading ? (
          <Loading label="加载市场脉搏…" />
        ) : breadth.error ? (
          <div className="p-5">
            <ErrorState error={breadth.error} />
          </div>
        ) : (
          <div className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-6">
              {/* 左侧：涨跌比与情绪状态 */}
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-medium text-muted">市场涨跌比</span>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      mood.tone === "up"
                        ? "bg-up/12 text-up"
                        : mood.tone === "down"
                          ? "bg-down/12 text-down"
                          : "bg-clay/12 text-clay"
                    }`}
                  >
                    {mood.label}
                  </span>
                  {b?.latest_date && (
                    <span className="nums text-xs text-muted">截至 {b.latest_date}</span>
                  )}
                </div>
                <div className="mt-2 flex items-baseline gap-4">
                  <AnimatedNumber
                    value={ratioVal}
                    format={(v) => v.toFixed(2)}
                    className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl"
                  />
                  {latest && (
                    <div className="flex items-center gap-3 text-xs">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-up/10 px-2 py-1 font-medium text-up">
                        <span aria-hidden>▲</span>
                        涨停 <span className="nums">{latest.limit_up}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-down/10 px-2 py-1 font-medium text-down">
                        <span aria-hidden>▼</span>
                        跌停 <span className="nums">{latest.limit_down}</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* 右侧：等权指数实时累计收益细线分组 */}
              <div className="flex flex-wrap items-center gap-6 sm:divide-x sm:divide-line/70">
                <div>
                  <div className="text-xs text-muted">全市场等权（2025起）</div>
                  <div className={`mt-1 text-xl font-semibold nums ${signClass(lastEwi)}`}>
                    {signArrow(lastEwi) && (
                      <span aria-hidden className="mr-1 text-xs">
                        {signArrow(lastEwi)}
                      </span>
                    )}
                    <AnimatedNumber
                      value={lastEwi != null ? lastEwi * 100 : null}
                      format={(v) => fmtPct(v)}
                    />
                  </div>
                </div>
                <div className="sm:pl-6">
                  <div className="text-xs text-muted">上证等权（2025起）</div>
                  <div className={`mt-1 text-xl font-semibold nums ${signClass(lastShewi)}`}>
                    {signArrow(lastShewi) && (
                      <span aria-hidden className="mr-1 text-xs">
                        {signArrow(lastShewi)}
                      </span>
                    )}
                    <AnimatedNumber
                      value={lastShewi != null ? lastShewi * 100 : null}
                      format={(v) => fmtPct(v)}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 动态涨跌比例能量条 */}
            <div className="mt-6">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-medium text-up">▲ 上涨</span>
                  <AnimatedNumber
                    value={b?.up}
                    format={(v) => fmtInt(Math.round(v))}
                    className="text-base font-semibold text-up"
                  />
                  <span className="nums text-muted">({upPct.toFixed(1)}%)</span>
                </div>
                <div className="flex items-baseline gap-1.5 text-muted">
                  <span>平盘</span>
                  <span className="nums font-medium text-ink">{fmtInt(b?.flat)}</span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="nums text-muted">({downPct.toFixed(1)}%)</span>
                  <AnimatedNumber
                    value={b?.down}
                    format={(v) => fmtInt(Math.round(v))}
                    className="text-base font-semibold text-down"
                  />
                  <span className="font-medium text-down">下跌 ▼</span>
                </div>
              </div>
              <div
                className="flex h-2.5 w-full overflow-hidden rounded-full bg-panel2"
                role="img"
                aria-label={`市场涨跌比例：上涨 ${upPct.toFixed(1)}%，平盘 ${flatPct.toFixed(1)}%，下跌 ${downPct.toFixed(1)}%`}
              >
                <div
                  className="h-full bg-up transition-[width] duration-700 ease-out"
                  style={{ width: `${upPct}%` }}
                />
                <div
                  className="h-full bg-muted/35 transition-[width] duration-700 ease-out"
                  style={{ width: `${flatPct}%` }}
                />
                <div
                  className="h-full bg-down transition-[width] duration-700 ease-out"
                  style={{ width: `${downPct}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 一体化双栏图表舞台：宽屏并排一屏总览，窄屏无缝堆叠 */}
      <section className="surface-section overflow-hidden">
        <div className="grid divide-y divide-line/70 xl:grid-cols-12 xl:divide-x xl:divide-y-0">
          <div className="p-5 xl:col-span-7">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-ink">指数走势</h2>
                <p className="mt-0.5 text-xs text-muted">全市场等权 + 上证主板等权累计收益</p>
              </div>
              <RangeTabs value={indexRange} onChange={setIndexRange} />
            </div>
            {ewi.isLoading ? (
              <Loading />
            ) : ewi.error ? (
              <ErrorState error={ewi.error} />
            ) : (
              <IndexLineChart
                height={350}
                series={[
                  { name: "全市场等权", points: ewiPoints, color: C.clay },
                  { name: "上证等权", points: shewiPoints, color: C.blue },
                ]}
              />
            )}
          </div>

          <div className="p-5 xl:col-span-5">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-ink">每日涨跌家数</h2>
                <p className="mt-0.5 text-xs text-muted">点击任意柱子下钻当日个股明细</p>
              </div>
              <RangeTabs value={adRange} onChange={setAdRange} />
            </div>
            {series.isLoading ? (
              <Loading />
            ) : series.error ? (
              <ErrorState error={series.error} />
            ) : (
              <AdvanceDeclineChart points={adPoints} onPick={setPickedDate} height={350} />
            )}
          </div>
        </div>
      </section>

      {pickedDate && (
        <div className="animate-view-in">
          <DayMoversPanel
            date={pickedDate}
            onClose={() => setPickedDate(null)}
            onOpenStock={onOpenStock}
          />
        </div>
      )}
    </div>
  );
}
