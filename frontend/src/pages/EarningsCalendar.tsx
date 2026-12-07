import { useEffect, useMemo, useState } from "react";
import { useEarningsCalendarDates, useEarningsCalendarDay } from "../api/client";
import type { EarningsCalendarRow } from "../api/types";
import { FavoriteStar } from "../components/FavoriteStar";
import { IconChevronLeft, IconChevronRight } from "../components/Icons";
import { Empty, ErrorState, Loading } from "../components/States";
import { fmtPctDecimal, fmtPctRange, fmtPeriodLabel, fmtYi } from "../lib/format";
import { useFavorites } from "../lib/favorites";

type TypeFilter = "all" | "report" | "express" | "forecast";

const FILTER_OPTIONS: { key: TypeFilter; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "report", label: "正式财报" },
  { key: "express", label: "业绩快报" },
  { key: "forecast", label: "业绩预告" },
];

const INITIAL_ROWS = 100;

const POSITIVE_TYPES = new Set(["预增", "扭亏", "续盈", "略增"]);
const NEGATIVE_TYPES = new Set(["预减", "首亏", "续亏", "略减"]);

const forecastTypeClass = (t: string | null) =>
  t == null ? "text-muted" : POSITIVE_TYPES.has(t) ? "text-up" : NEGATIVE_TYPES.has(t) ? "text-down" : "text-ink";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

const shiftMonth = (month: string, delta: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const buildMonthCells = (month: string): (number | null)[] => {
  const [y, m] = month.split("-").map(Number);
  const leadBlanks = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells: (number | null)[] = Array(leadBlanks).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  return cells;
};

function heatClass(count: number, maxCount: number): string {
  if (count <= 0) return "";
  const r = maxCount > 0 ? count / maxCount : 0;
  if (r >= 0.65) return "bg-clay/22";
  if (r >= 0.25) return "bg-clay/12";
  return "bg-clay/[0.06]";
}

function Tag({ label, className }: { label: string; className: string }) {
  return <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${className}`}>{label}</span>;
}

function CalendarRow({ row, onPick }: { row: EarningsCalendarRow; onPick: (code: string) => void }) {
  const name = row.code_name ?? row.code;
  return (
    <div
      onClick={() => onPick(row.code)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPick(row.code);
        }
      }}
      role="button"
      tabIndex={0}
      className="grid min-h-[58px] w-full cursor-pointer grid-cols-[36px_minmax(0,1fr)] items-start gap-2.5 rounded-lg px-2 py-3 text-left transition hover:bg-panel2/75"
    >
      <FavoriteStar code={row.code} name={row.code_name} />
      <div className="min-w-0 pt-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-medium text-ink">{name}</span>
          <span className="nums shrink-0 text-xs text-muted">{row.code}</span>
          <span className="flex flex-wrap gap-1.5">
            {row.report && <Tag label="正式财报" className="bg-clay/12 text-clay" />}
            {row.express && <Tag label="快报" className="bg-panel2 text-ink" />}
            {row.forecast && <Tag label="预告" className="bg-panel2 text-muted" />}
          </span>
        </div>
        <div className="mt-1.5 space-y-1 text-xs leading-relaxed text-muted">
          {row.report && (
            <div>
              {fmtPeriodLabel(row.report.end_date)} · 单季营收{" "}
              <span className="nums text-ink">{fmtYi(row.report.q_revenue)}</span> · 单季净利{" "}
              <span className="nums text-ink">{fmtYi(row.report.q_net_profit)}</span> · 净利同比{" "}
              <span className="nums text-ink">{fmtPctDecimal(row.report.q_netprofit_yoy)}</span>
            </div>
          )}
          {row.express && (
            <div>
              {fmtPeriodLabel(row.express.end_date)} 快报 · 营收{" "}
              <span className="nums text-ink">{fmtYi(row.express.revenue)}</span> · 净利{" "}
              <span className="nums text-ink">{fmtYi(row.express.n_income)}</span> · 扣非同比{" "}
              <span className="nums text-ink">{fmtPctDecimal(row.express.yoy_dedu_np)}</span>
            </div>
          )}
          {row.forecast && (
            <div>
              {fmtPeriodLabel(row.forecast.end_date)} 预告 ·{" "}
              <span className={`font-medium ${forecastTypeClass(row.forecast.type)}`}>
                {POSITIVE_TYPES.has(row.forecast.type ?? "")
                  ? "▲ "
                  : NEGATIVE_TYPES.has(row.forecast.type ?? "")
                    ? "▼ "
                    : ""}
                {row.forecast.type ?? "—"}
              </span>{" "}
              · 净利变动 <span className="nums text-ink">{fmtPctRange(row.forecast.p_change_min, row.forecast.p_change_max)}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** 财报日历：左热力月历 + 右侧时间轴披露流（双栏 Split View）。 */
export function EarningsCalendar({ onOpenStock }: { onOpenStock: (code: string) => void }) {
  const [month, setMonth] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<TypeFilter>("all");
  const [onlyFav, setOnlyFav] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { isFavorite } = useFavorites();

  const dates = useEarningsCalendarDates(month);
  const [latestDate, setLatestDate] = useState<string | null>(null);
  useEffect(() => {
    const latest = dates.data?.latest_date;
    if (!latest) return;
    if (!latestDate || latest > latestDate) setLatestDate(latest);
    if (!month) {
      setMonth(latest.slice(0, 7));
      setSelected(latest);
    }
  }, [dates.data, month, latestDate]);

  const day = useEarningsCalendarDay(selected);

  const { countByDate, maxCount } = useMemo(() => {
    const m = new Map<string, number>();
    let max = 0;
    for (const d of dates.data?.days ?? []) {
      const c = d.report_count + d.express_count + d.forecast_count;
      m.set(d.date, c);
      if (c > max) max = c;
    }
    return { countByDate: m, maxCount: max };
  }, [dates.data]);

  const rows = useMemo(() => {
    let r = day.data?.rows ?? [];
    if (filter !== "all") r = r.filter((row) => row[filter] != null);
    if (onlyFav) r = r.filter((row) => isFavorite(row.code));
    return r;
  }, [day.data, filter, onlyFav, isFavorite]);

  const shown = showAll ? rows : rows.slice(0, INITIAL_ROWS);
  const today = todayStr();

  const pickerYears = useMemo(() => {
    const end = new Date().getFullYear();
    return Array.from({ length: 16 }, (_, i) => end - i);
  }, []);

  const pickDate = (date: string) => {
    setSelected(date);
    setShowAll(false);
    if (date.slice(0, 7) !== month) setMonth(date.slice(0, 7));
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-0 lg:divide-x lg:divide-line">
      {/* 左栏：粘性热力月历 */}
      <aside className="lg:sticky lg:top-16 lg:self-start lg:pr-7">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">披露热力日历</h2>
            <p className="mt-0.5 text-xs text-muted">色块越深代表当日披露越密集</p>
          </div>
          {latestDate && (
            <button
              onClick={() => pickDate(latestDate)}
              className="min-h-[30px] rounded-lg px-2 py-1 text-xs font-medium text-clay transition hover:bg-clay/10"
            >
              最新 {latestDate.slice(5)}
            </button>
          )}
        </div>

        {dates.isLoading || !month ? (
          <Loading />
        ) : dates.error ? (
          <ErrorState error={dates.error} />
        ) : (
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <button
                onClick={() => setMonth(shiftMonth(month, -1))}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-muted transition hover:border-clay/50 hover:text-clay"
                aria-label="上个月"
              >
                <IconChevronLeft size={16} />
              </button>
              <div className="flex items-center gap-1.5">
                <select
                  value={Number(month.slice(0, 4))}
                  onChange={(e) => setMonth(`${e.target.value}-${month.slice(5, 7)}`)}
                  aria-label="选择年份"
                  className="nums min-h-[32px] rounded-lg border border-line bg-panel px-2 py-1 text-xs font-medium text-ink outline-none focus:border-clay"
                >
                  {pickerYears.map((y) => (
                    <option key={y} value={y}>
                      {y}年
                    </option>
                  ))}
                </select>
                <select
                  value={Number(month.slice(5, 7))}
                  onChange={(e) =>
                    setMonth(`${month.slice(0, 4)}-${String(Number(e.target.value)).padStart(2, "0")}`)
                  }
                  aria-label="选择月份"
                  className="nums min-h-[32px] rounded-lg border border-line bg-panel px-2 py-1 text-xs font-medium text-ink outline-none focus:border-clay"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {m}月
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={() => setMonth(shiftMonth(month, 1))}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-muted transition hover:border-clay/50 hover:text-clay"
                aria-label="下个月"
              >
                <IconChevronRight size={16} />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-1 text-xs font-medium text-muted">
                  {w}
                </div>
              ))}
              {buildMonthCells(month).map((d, i) => {
                if (d == null) return <div key={`b${i}`} className="h-12" />;
                const date = `${month}-${String(d).padStart(2, "0")}`;
                const count = countByDate.get(date) ?? 0;
                const isFuture = date > today;
                const isSelected = date === selected;
                const isToday = date === today;
                return (
                  <button
                    key={date}
                    disabled={isFuture}
                    onClick={() => pickDate(date)}
                    aria-pressed={isSelected}
                    aria-label={`${date}${count > 0 ? `，${count}条披露` : "，无披露"}`}
                    className={`flex h-12 flex-col items-center justify-center rounded-lg border text-center transition ${
                      isSelected
                        ? "border-clay bg-accentFill text-white"
                        : isFuture
                          ? "cursor-not-allowed border-transparent text-muted/35"
                          : `${heatClass(count, maxCount)} ${
                              isToday ? "border-clay/50" : "border-transparent"
                            } hover:border-clay/60`
                    }`}
                  >
                    <span className={`nums text-xs font-semibold ${isSelected ? "text-white" : "text-ink"}`}>
                      {d}
                    </span>
                    <span
                      className={`nums text-[11px] leading-tight ${
                        isSelected
                          ? "text-white/90"
                          : count > 0
                            ? "font-medium text-clay"
                            : "text-transparent"
                      }`}
                    >
                      {count > 0 ? count : "·"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </aside>

      {/* 右栏：当日披露时间轴流 */}
      <section className="min-w-0 lg:pl-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
          <div>
            <h3 className="text-lg font-semibold text-ink">
              {selected ? `${selected} 财报披露` : "当日披露"}
            </h3>
            {day.data && (
              <p className="mt-0.5 text-xs text-muted">
                共 {rows.length} 家{filter !== "all" || onlyFav ? "（已过滤）" : ""} · 点击直达个股研究
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div role="tablist" aria-label="披露类型过滤" className="flex gap-1">
              {FILTER_OPTIONS.map((o) => {
                const active = filter === o.key;
                return (
                  <button
                    key={o.key}
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setFilter(o.key);
                      setShowAll(false);
                    }}
                    className={`min-h-[30px] rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      active ? "bg-clay/12 text-clay" : "text-muted hover:bg-panel2 hover:text-ink"
                    }`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
            <label className="flex min-h-[30px] cursor-pointer items-center gap-1.5 text-xs font-medium text-ink">
              <input
                type="checkbox"
                checked={onlyFav}
                onChange={(e) => {
                  setOnlyFav(e.target.checked);
                  setShowAll(false);
                }}
                className="h-3.5 w-3.5 accent-clay"
              />
              <span>只看收藏</span>
            </label>
          </div>
        </div>

        <div className="divide-y divide-line/60">
          {!selected || day.isLoading ? (
            <Loading />
          ) : day.error ? (
            <ErrorState error={day.error} />
          ) : rows.length === 0 ? (
            <Empty
              label={
                onlyFav || filter !== "all"
                  ? "当前过滤条件下无披露记录，试试放宽过滤。"
                  : "当日无财报披露，可在左侧日历选择带数字标注的日期。"
              }
            />
          ) : (
            <>
              {shown.map((row) => (
                <CalendarRow key={row.code} row={row} onPick={onOpenStock} />
              ))}
              {rows.length > INITIAL_ROWS && !showAll && (
                <button
                  onClick={() => setShowAll(true)}
                  className="mt-2 min-h-[40px] w-full rounded-lg py-2 text-xs font-medium text-clay transition hover:bg-panel2"
                >
                  显示全部 {rows.length} 家
                </button>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
