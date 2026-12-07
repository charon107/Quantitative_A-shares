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
    <div className="space-y-8">
      {/* 开放式顶部市场脉搏横幅（无卡片外框，以 1px 底线与下方图表区衔接） */}
      <section
        aria-label="市场宽度与核心指数概览"
        className={`-mx-4 border-b border-line px-4 pt-2 pb-7 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 ${mood.wash}`}
      >
        {breadth.isLoading ? (
          <Loading label="加载市场脉搏…" />
        ) : breadth.error ? (
          <ErrorState error={breadth.error} />
        ) : (
          <div>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-medium tracking-wide text-muted">全市场涨跌比</span>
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
                <div className="mt-2 flex flex-wrap items-baseline gap-4">
                  <AnimatedNumber
                    value={ratioVal}
                    format={(v) => v.toFixed(2)}
                    className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl"
                  />
                  {latest && (
                    <div className="flex items-center gap-2.5 text-xs">
                      <span className="inline-flex items-center gap-1 rounded-md bg-up/10 px-2 py-1 font-medium text-up">
                        <span aria-hidden>▲</span>
                        涨停 <span className="nums">{latest.limit_up}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-down/10 px-2 py-1 font-medium text-down">
                        <span aria-hidden>▼</span>
                        跌停 <span className="nums">{latest.limit_down}</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 sm:divide-x sm:divide-line">
                <div>
                  <div className="text-xs text-muted">全市场等权（2025起）</div>
                  <div className={`mt-1 text-2xl font-semibold nums ${signClass(lastEwi)}`}>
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
                  <div className={`mt-1 text-2xl font-semibold nums ${signClass(lastShewi)}`}>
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

            {/* 贯穿全宽的动态涨跌比例能量条 */}
            <div className="mt-7">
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
                className="flex h-2 w-full overflow-hidden rounded-full bg-panel2"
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

      {/* 无框开放双栏图表舞台：用 1px 竖线直接分隔，无卡片套壳 */}
      <section className="grid gap-8 xl:grid-cols-12 xl:gap-0 xl:divide-x xl:divide-line">
        <div className="xl:col-span-7 xl:pr-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-ink">指数走势</h2>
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
              height={370}
              series={[
                { name: "全市场等权", points: ewiPoints, color: C.clay },
                { name: "上证等权", points: shewiPoints, color: C.blue },
              ]}
            />
          )}
        </div>

        <div className="border-t border-line pt-7 xl:col-span-5 xl:border-t-0 xl:pt-0 xl:pl-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-ink">每日涨跌家数</h2>
              <p className="mt-0.5 text-xs text-muted">点击柱子在下方展开当日涨跌个股</p>
            </div>
            <RangeTabs value={adRange} onChange={setAdRange} />
          </div>
          {series.isLoading ? (
            <Loading />
          ) : series.error ? (
            <ErrorState error={series.error} />
          ) : (
            <AdvanceDeclineChart points={adPoints} onPick={setPickedDate} height={370} />
          )}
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
