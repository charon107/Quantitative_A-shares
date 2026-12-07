import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import ReactECharts from "echarts-for-react";
import {
  useCancelOrder,
  useCreateAccount,
  usePaperAccounts,
  usePaperCashFlows,
  usePaperEquityCurve,
  usePaperFills,
  usePaperMetrics,
  usePaperOrders,
  usePaperOverview,
  usePaperPositions,
  usePlaceOrder,
  useQuotes,
  useResetAccount,
  useUpdateCostPrice,
  type PaperAccountItem,
} from "../api/client";
import type {
  IndexPoint,
  PaperAccount,
  PaperCashFlowType,
  PaperEquityCurvePoint,
  PaperOrderSide,
  PaperOrderStatus,
  PaperPosition,
  PaperPriceType,
} from "../api/types";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { IconAlert } from "../components/Icons";
import { RangeTabs, type RangeKey } from "../components/RangeTabs";
import { SearchBox } from "../components/SearchBox";
import { Empty, ErrorState, Loading } from "../components/States";
import { fmtMoney, fmtPct, fmtPrice, signArrow, signClass } from "../lib/format";
import { useSliceByRange } from "../lib/useSliceByRange";
import { useChartTheme } from "../theme/echarts";

const SELECTED_KEY = "paper_selected_account_id";

const INIT_CASH_PRESETS = [
  { label: "10 万", value: 100_000 },
  { label: "50 万", value: 500_000 },
  { label: "100 万", value: 1_000_000 },
  { label: "500 万", value: 5_000_000 },
] as const;

const MAX_ORDER_QTY = 1_000_000;

const genRequestId = (): string =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;

const SIDE_LABEL: Record<PaperOrderSide, string> = { buy: "买入", sell: "卖出" };
const PRICE_TYPE_LABEL: Record<PaperPriceType, string> = { market: "市价", limit: "限价" };
const STATUS_LABEL: Record<PaperOrderStatus, string> = {
  pending: "待成交",
  filled: "已成交",
  cancelled: "已撤单",
  expired: "已过期",
  rejected: "已拒绝",
};
const STATUS_CLASS: Record<PaperOrderStatus, string> = {
  pending: "bg-amber/15 text-amber",
  filled: "bg-up/12 text-up",
  cancelled: "bg-panel2 text-muted",
  expired: "bg-panel2 text-muted",
  rejected: "bg-danger/12 text-danger",
};
const FLOW_LABEL: Record<PaperCashFlowType, string> = {
  freeze: "冻结",
  unfreeze: "解冻",
  buy: "买入",
  sell: "卖出",
  reset: "重置",
};

const RISK_DISCLOSURE =
  "本功能为模拟交易，不构成任何投资建议；成交按收盘价撮合，与真实交易存在差异；历史行情为前复权数据，长期持仓收益可能与真实情况存在偏差。";

const fmtTime = (s: string | null | undefined) => (s ? s.replace("T", " ").slice(0, 16) : "—");

function estimateFee(amount: number, side: PaperOrderSide) {
  const commission = Math.max(5, amount * 0.00025);
  const stampTax = side === "sell" ? amount * 0.0005 : 0;
  return { commission, stampTax, fee: commission + stampTax };
}

export function PaperTrade() {
  const qc = useQueryClient();
  const accounts = usePaperAccounts();
  const [selectedId, setSelectedId] = useState<string | null>(() => localStorage.getItem(SELECTED_KEY));

  const pick = (id: string) => {
    setSelectedId(id);
    localStorage.setItem(SELECTED_KEY, id);
  };

  if (accounts.isLoading) return <Loading label="加载账户…" />;
  if (accounts.error) return <ErrorState error={accounts.error} />;

  const items = accounts.data?.items ?? [];
  if (items.length === 0) {
    return (
      <CreateAccountForm
        onCreated={(acc) => {
          pick(acc.account_id);
          qc.setQueryData<{ items: PaperAccountItem[] }>(["paper", "accounts"], (old) => ({
            items: [
              ...(old?.items ?? []),
              { account_id: acc.account_id, name: acc.name, status: "active" },
            ],
          }));
        }}
      />
    );
  }

  const accountId = items.some((a) => a.account_id === selectedId) ? selectedId! : items[0].account_id;
  return (
    <PaperDashboard
      items={items}
      accountId={accountId}
      onSelectAccount={pick}
      onAccountGone={() => {
        localStorage.removeItem(SELECTED_KEY);
        setSelectedId(null);
        qc.invalidateQueries({ queryKey: ["paper", "accounts"] });
      }}
    />
  );
}

// ========== 创建账户（去卡片化居中引导） ==========

function CreateAccountForm({ onCreated }: { onCreated: (acc: PaperAccount) => void }) {
  const [name, setName] = useState("");
  const [preset, setPreset] = useState<number | "custom">(1_000_000);
  const [customCash, setCustomCash] = useState("");
  const create = useCreateAccount();

  const initCash = preset === "custom" ? Number(customCash) : preset;
  const valid = name.trim().length > 0 && Number.isFinite(initCash) && initCash > 0;

  const submit = () => {
    if (!valid || create.isPending) return;
    create.mutate(
      { name: name.trim(), init_cash: initCash },
      { onSuccess: (acc) => onCreated(acc) },
    );
  };

  return (
    <div className="mx-auto max-w-md pt-8 sm:pt-12">
      <div className="mb-7">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">创建模拟账户</h2>
        <p className="mt-1.5 text-sm text-muted">虚拟资金练习交易，委托于次日收盘价自动撮合。</p>
      </div>
      <div className="space-y-5">
        <div>
          <label htmlFor="create-account-name" className="mb-1.5 block text-xs font-medium text-muted">
            账户名称
          </label>
          <input
            id="create-account-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：我的模拟盘"
            className="min-h-[42px] w-full rounded-xl border border-line bg-panel px-4 py-2.5 text-sm text-ink placeholder:text-muted outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
          />
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-medium text-muted">初始资金</span>
          <div className="flex flex-wrap gap-2">
            {INIT_CASH_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                aria-pressed={preset === p.value}
                onClick={() => setPreset(p.value)}
                className={`min-h-[36px] rounded-xl border px-3.5 py-1.5 text-sm font-medium transition ${
                  preset === p.value
                    ? "border-clay bg-clay/12 text-clay"
                    : "border-line bg-panel text-muted hover:text-ink"
                }`}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={preset === "custom"}
              onClick={() => setPreset("custom")}
              className={`min-h-[36px] rounded-xl border px-3.5 py-1.5 text-sm font-medium transition ${
                preset === "custom"
                  ? "border-clay bg-clay/12 text-clay"
                  : "border-line bg-panel text-muted hover:text-ink"
              }`}
            >
              自定义
            </button>
          </div>
          {preset === "custom" && (
            <input
              value={customCash}
              onChange={(e) => setCustomCash(e.target.value)}
              type="number"
              min={1}
              aria-label="自定义初始资金（元）"
              placeholder="输入金额（元）"
              className="nums mt-2.5 min-h-[42px] w-full rounded-xl border border-line bg-panel px-4 py-2.5 text-sm text-ink placeholder:text-muted outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
            />
          )}
        </div>
        {create.error && <ErrorState error={create.error} />}
        <button
          onClick={submit}
          disabled={!valid || create.isPending}
          className="min-h-[44px] w-full rounded-xl bg-accentFill px-4 py-2.5 text-sm font-medium text-white transition hover:bg-clayDark active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {create.isPending ? "创建中…" : "创建账户"}
        </button>
        <p className="text-xs leading-relaxed text-muted">{RISK_DISCLOSURE}</p>
      </div>
    </div>
  );
}

// ========== 双栏交易终端主工作台 ==========

function PaperDashboard({
  items,
  accountId,
  onSelectAccount,
  onAccountGone,
}: {
  items: PaperAccountItem[];
  accountId: string;
  onSelectAccount: (id: string) => void;
  onAccountGone: () => void;
}) {
  const overview = usePaperOverview(accountId);
  const positions = usePaperPositions(accountId);
  const [prefill, setPrefill] = useState<{ code: string; side: PaperOrderSide; seq: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const reset = useResetAccount(accountId);

  useEffect(() => {
    const err = overview.error;
    if (err instanceof Error && err.message.startsWith("404")) onAccountGone();
  }, [overview.error, onAccountGone]);

  if (overview.isLoading) return <Loading label="加载账户…" />;
  if (overview.error) return <ErrorState error={overview.error} />;
  const ov = overview.data!;

  const copyId = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(accountId);
      } else {
        const ta = document.createElement("textarea");
        ta.value = accountId;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const confirmReset = () => {
    reset.mutate(undefined, {
      onSuccess: () => {
        setConfirmOpen(false);
        onAccountGone();
      },
    });
  };

  const pnlArrow = signArrow(ov.total_pnl);

  return (
    <div className="space-y-6">
      {/* 顶部精简账户工具带 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="选择模拟账户"
            value={accountId}
            onChange={(e) => onSelectAccount(e.target.value)}
            className="min-h-[36px] rounded-lg border border-line bg-panel px-3 py-1 text-sm font-semibold text-ink outline-none focus:border-clay"
          >
            {items.map((a) => (
              <option key={a.account_id} value={a.account_id}>
                {a.name}
              </option>
            ))}
          </select>
          <span className="nums text-xs text-muted">ID: {accountId}</span>
          <button
            onClick={copyId}
            className="min-h-[28px] rounded px-1.5 text-xs font-medium text-clay hover:bg-clay/10"
          >
            {copied ? "已复制" : "复制"}
          </button>
          {ov.asof_date && (
            <span className="nums hidden text-xs text-muted sm:inline">· 估值日 {ov.asof_date}</span>
          )}
        </div>

        <button
          onClick={() => setConfirmOpen(true)}
          disabled={reset.isPending}
          className="min-h-[34px] rounded-lg border border-danger/35 px-3 py-1 text-xs font-medium text-danger transition hover:bg-danger/10 disabled:opacity-50"
        >
          {reset.isPending ? "重置中…" : "重置账户"}
        </button>
      </div>

      {/* 主工作区：左资产+净值+合并账簿 (66%) | 右粘性停靠下单台 (34%) */}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-0 xl:divide-x xl:divide-line">
        {/* 左侧主区 */}
        <div className="min-w-0 space-y-8 xl:pr-8">
          {/* 无框开放资产头条 */}
          <section className="flex flex-wrap items-end justify-between gap-6 border-b border-line pb-6">
            <div>
              <div className="text-xs font-medium text-muted">账户总资产（元）</div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
                <AnimatedNumber
                  value={ov.total_asset}
                  format={(v) => fmtMoney(v)}
                  className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl"
                />
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold nums ${
                    ov.total_pnl > 0
                      ? "bg-up/12 text-up"
                      : ov.total_pnl < 0
                        ? "bg-down/12 text-down"
                        : "bg-panel2 text-muted"
                  }`}
                >
                  {pnlArrow && <span aria-hidden>{pnlArrow}</span>}
                  {ov.total_pnl > 0 ? "+" : ""}
                  {fmtMoney(ov.total_pnl)} ({fmtPct(ov.total_return_pct)})
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 sm:divide-x sm:divide-line">
              <div>
                <div className="text-xs text-muted">可用资金</div>
                <div className="mt-0.5 text-base font-semibold nums text-ink">{fmtMoney(ov.cash)}</div>
              </div>
              <div className="sm:pl-6">
                <div className="text-xs text-muted">持仓市值</div>
                <div className="mt-0.5 text-base font-semibold nums text-ink">
                  {fmtMoney(ov.market_value)}
                </div>
              </div>
              <div className="sm:pl-6">
                <div className="text-xs text-muted">持仓数</div>
                <div className="mt-0.5 text-base font-semibold nums text-ink">
                  {ov.position_count} 只
                </div>
              </div>
            </div>
          </section>

          {/* 无框净值曲线 */}
          <EquityCurveSection accountId={accountId} />

          {/* 合并式下划线账簿：持仓 / 委托 / 成交 / 资金流水 */}
          <UnifiedLedgerSection
            accountId={accountId}
            positions={positions.data?.items ?? []}
            posLoading={positions.isLoading}
            posError={positions.error}
            onSell={(code) => setPrefill({ code, side: "sell", seq: Date.now() })}
          />

          <p className="border-t border-line pt-4 text-xs leading-relaxed text-muted">
            {RISK_DISCLOSURE}
          </p>
        </div>

        {/* 右侧粘性停靠下单台 */}
        <aside className="xl:sticky xl:top-16 xl:self-start xl:pl-7">
          <OrderTicket
            accountId={accountId}
            cash={ov.cash}
            positions={positions.data?.items ?? []}
            prefill={prefill}
          />
        </aside>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="重置模拟账户"
        description="确定要重置模拟账户吗？资金与持仓将恢复到初始状态，当前委托与记录也将清空且不可撤销。"
        confirmLabel="确认重置"
        cancelLabel="保留账户"
        destructive
        pending={reset.isPending}
        onConfirm={confirmReset}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

// ========== 无框净值曲线 ==========

function EquityCurveSection({ accountId }: { accountId: string }) {
  const [range, setRange] = useState<RangeKey>("ALL");
  const curve = usePaperEquityCurve(accountId);
  const metrics = usePaperMetrics(accountId);

  const curvePoints = useSliceByRange(curve.data?.curve, range);
  const benchPoints = useSliceByRange(curve.data?.benchmark, range);
  const m = metrics.data;

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-ink">净值曲线</h3>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {m ? (
              <>
                <span>
                  累计 <b className={`nums ${signClass(m.total_return_pct)}`}>{fmtPct(m.total_return_pct)}</b>
                </span>
                <span>
                  年化 <b className={`nums ${signClass(m.annualized_return_pct)}`}>{fmtPct(m.annualized_return_pct)}</b>
                </span>
                <span>
                  最大回撤 <b className="nums text-down">{m.max_drawdown_pct == null ? "—" : `${m.max_drawdown_pct.toFixed(2)}%`}</b>
                </span>
                <span>
                  胜率 <b className="nums text-ink">{m.win_rate == null ? "—" : `${(m.win_rate * 100).toFixed(1)}%`}</b>
                </span>
              </>
            ) : (
              <span>账户收益率 vs 全市场等权指数（起点 0%）</span>
            )}
          </div>
        </div>
        <RangeTabs value={range} onChange={setRange} />
      </div>

      {curve.isLoading ? (
        <Loading />
      ) : curve.error ? (
        <ErrorState error={curve.error} />
      ) : curvePoints.length === 0 ? (
        <Empty label="暂无净值数据，下单后将在收盘撮合生成每日净值曲线。" />
      ) : (
        <EquityChart curve={curvePoints} benchmark={benchPoints} height={290} />
      )}
    </section>
  );
}

function EquityChart({
  curve,
  benchmark,
  height = 290,
}: {
  curve: PaperEquityCurvePoint[];
  benchmark: IndexPoint[];
  height?: number;
}) {
  const { C, axisBase, baseOption, tooltipBase } = useChartTheme();
  const series = [
    { name: "账户净值", color: C.clay, points: curve.map((p) => ({ date: p.date, value: p.return_pct })) },
    {
      name: "全市场等权",
      color: C.blue,
      points: benchmark
        .filter((p) => p.value != null)
        .map((p) => ({ date: p.date, value: +(p.value! * 100).toFixed(2) })),
    },
  ];

  const longest = series.reduce((a, b) => (a.points.length >= b.points.length ? a : b));
  const dates = longest.points.map((p) => p.date);

  const seriesDefs = series.map((s, idx) => {
    const valMap = new Map(s.points.map((p) => [p.date, p.value]));
    return {
      name: s.name,
      type: "line" as const,
      data: dates.map((d) => valMap.get(d) ?? null),
      smooth: true,
      showSymbol: false,
      lineStyle: { color: s.color, width: 2 },
      itemStyle: { color: s.color },
      ...(idx === 0
        ? {
            areaStyle: {
              color: {
                type: "linear" as const,
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: `${s.color}22` },
                  { offset: 1, color: `${s.color}00` },
                ],
              },
            },
          }
        : {}),
    };
  });

  const tooltipFormatter = (params: { seriesName: string; dataIndex: number; value: number | null }[]) => {
    const i = params?.[0]?.dataIndex ?? 0;
    const rows = params
      .filter((s) => s.value != null)
      .map(
        (s) =>
          `<div style="display:flex;justify-content:space-between;gap:22px"><span style="color:${C.muted}">${s.seriesName}</span><b style="font-variant-numeric:tabular-nums">${s.value}%</b></div>`,
      )
      .join("");
    return `<div style="font-weight:600;margin-bottom:4px">${dates[i]}</div>${rows}`;
  };

  const option = baseOption({
    legend: {
      data: seriesDefs.map((s) => s.name),
      top: 0,
      textStyle: { color: C.muted, fontSize: 11 },
      itemWidth: 20,
      itemHeight: 2,
    },
    grid: { left: 48, right: 20, top: 30, bottom: 26 },
    tooltip: { trigger: "axis", ...tooltipBase, formatter: tooltipFormatter },
    xAxis: { type: "category", data: dates, boundaryGap: false, ...axisBase },
    yAxis: {
      type: "value",
      ...axisBase,
      axisLabel: { ...axisBase.axisLabel, formatter: "{value}%" },
    },
    series: seriesDefs,
  });

  const rangeLabel = dates.length ? `${dates[0]} 至 ${dates[dates.length - 1]}` : "暂无数据";
  return (
    <div role="img" aria-label={`模拟盘账户净值与全市场等权指数对比曲线，区间 ${rangeLabel}`}>
      <ReactECharts option={option} style={{ height }} notMerge lazyUpdate />
    </div>
  );
}

// ========== 合并式下划线账簿（持仓 / 委托 / 成交 / 资金流水） ==========

type LedgerTab = "positions" | "orders" | "fills" | "flows";
type PosSortKey = "qty" | "market_value" | "pnl" | "pnl_pct";

function UnifiedLedgerSection({
  accountId,
  positions,
  posLoading,
  posError,
  onSell,
}: {
  accountId: string;
  positions: PaperPosition[];
  posLoading: boolean;
  posError: unknown;
  onSell: (code: string) => void;
}) {
  const [tab, setTab] = useState<LedgerTab>("positions");
  const [editing, setEditing] = useState<{ code: string; value: string } | null>(null);
  const [sort, setSort] = useState<{ key: PosSortKey; asc: boolean } | null>(null);

  const orders = usePaperOrders(accountId);
  const fills = usePaperFills(accountId);
  const flows = usePaperCashFlows(accountId);
  const cancel = useCancelOrder(accountId);
  const updateCost = useUpdateCostPrice(accountId);

  const sortedPositions = useMemo(() => {
    if (!sort) return positions;
    return [...positions].sort((a, b) => (sort.asc ? a[sort.key] - b[sort.key] : b[sort.key] - a[sort.key]));
  }, [positions, sort]);

  const toggleSort = (key: PosSortKey) => {
    setSort((prev) => (prev?.key === key ? { key, asc: !prev.asc } : { key, asc: false }));
  };

  const saveCost = () => {
    if (!editing) return;
    const v = Number(editing.value);
    if (!Number.isFinite(v) || v <= 0) return;
    updateCost.mutate({ code: editing.code, cost_price: v }, { onSuccess: () => setEditing(null) });
  };

  const tabs: { key: LedgerTab; label: string; count?: number }[] = [
    { key: "positions", label: "当前持仓", count: positions.length },
    { key: "orders", label: "委托", count: orders.data?.total },
    { key: "fills", label: "成交", count: fills.data?.total },
    { key: "flows", label: "资金流水", count: flows.data?.total },
  ];

  const sortHeader = (key: PosSortKey, label: string) => {
    const active = sort?.key === key;
    return (
      <th aria-sort={active ? (sort.asc ? "ascending" : "descending") : "none"} className="px-2.5 py-2.5 text-right font-medium">
        <button
          type="button"
          onClick={() => toggleSort(key)}
          className={`inline-flex items-center gap-1 transition hover:text-ink ${active ? "font-semibold text-clay" : ""}`}
        >
          <span>{label}</span>
          <span aria-hidden className="text-[11px]">{active ? (sort.asc ? "▲" : "▼") : "↕"}</span>
        </button>
      </th>
    );
  };

  return (
    <section>
      <div role="tablist" aria-label="交易账簿分类" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line">
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={`relative min-h-[40px] whitespace-nowrap px-3.5 py-2 text-sm font-medium transition ${
                active ? "text-clay" : "text-muted hover:text-ink"
              }`}
            >
              {t.label}
              {t.count != null && <span className="nums ml-1 text-xs opacity-75">({t.count})</span>}
              {active && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-clay" />}
            </button>
          );
        })}
      </div>

      <div key={tab} className="animate-view-in pt-3">
        {tab === "positions" &&
          (posLoading ? (
            <Loading />
          ) : posError ? (
            <ErrorState error={posError} />
          ) : sortedPositions.length === 0 ? (
            <Empty label="暂无持仓，可在右侧下单台搜索股票并买入。" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="py-2.5 pr-2 font-medium">股票</th>
                    {sortHeader("qty", "持仓/可卖")}
                    <th className="px-2.5 py-2.5 text-right font-medium">成本</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">现价</th>
                    {sortHeader("market_value", "市值")}
                    {sortHeader("pnl", "净盈利")}
                    {sortHeader("pnl_pct", "盈亏%")}
                    <th className="py-2.5 pl-2 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedPositions.map((p) => {
                    const arrow = signArrow(p.pnl);
                    return (
                      <tr key={p.code} className="border-b border-line/60 transition hover:bg-panel2/60">
                        <td className="py-2.5 pr-2">
                          <div className="font-medium text-ink">{p.name ?? "—"}</div>
                          <div className="nums text-xs text-muted">{p.code}</div>
                        </td>
                        <td className="px-2.5 py-2.5 text-right nums">
                          <div>{p.qty.toLocaleString("zh-CN")}</div>
                          <div className="text-xs text-muted">可卖 {p.sellable_qty.toLocaleString("zh-CN")}</div>
                        </td>
                        <td className="px-2.5 py-2.5 text-right">
                          {editing?.code === p.code ? (
                            <span className="inline-flex items-center justify-end gap-1">
                              <input
                                value={editing.value}
                                onChange={(e) => setEditing({ code: p.code, value: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") saveCost();
                                  if (e.key === "Escape") setEditing(null);
                                }}
                                type="number"
                                min={0}
                                step="0.01"
                                autoFocus
                                className="w-16 rounded border border-clay bg-panel px-1.5 py-0.5 text-right text-xs nums text-ink outline-none"
                              />
                              <button onClick={saveCost} disabled={updateCost.isPending} className="text-xs font-medium text-clay">
                                存
                              </button>
                              <button onClick={() => setEditing(null)} className="text-xs text-muted">
                                消
                              </button>
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-end gap-1">
                              <span className="nums">{fmtPrice(p.cost_price)}</span>
                              <button
                                onClick={() => setEditing({ code: p.code, value: String(p.cost_price) })}
                                className="text-xs text-muted hover:text-clay"
                                title="修改成本价"
                              >
                                改
                              </button>
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 text-right nums">{fmtPrice(p.last_close)}</td>
                        <td className="px-2.5 py-2.5 text-right nums">{fmtMoney(p.market_value)}</td>
                        <td className={`px-2.5 py-2.5 text-right nums font-medium ${signClass(p.pnl)}`}>
                          {arrow && <span aria-hidden className="mr-0.5 text-[11px]">{arrow}</span>}
                          {p.pnl > 0 ? "+" : ""}
                          {fmtMoney(p.pnl)}
                        </td>
                        <td className={`px-2.5 py-2.5 text-right nums font-medium ${signClass(p.pnl_pct)}`}>
                          {fmtPct(p.pnl_pct)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <button
                            onClick={() => onSell(p.code)}
                            disabled={p.sellable_qty <= 0}
                            className="min-h-[30px] rounded-lg border border-line bg-panel px-2.5 py-1 text-xs font-medium text-clay transition hover:border-clay hover:bg-clay/10 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            卖出
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}

        {tab === "orders" &&
          (orders.isLoading ? (
            <Loading />
          ) : orders.error ? (
            <ErrorState error={orders.error} />
          ) : !orders.data?.items.length ? (
            <Empty label="暂无委托记录" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="py-2.5 pr-2 font-medium">时间</th>
                    <th className="px-2.5 py-2.5 font-medium">股票</th>
                    <th className="px-2.5 py-2.5 font-medium">方向/方式</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">限价</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">数量</th>
                    <th className="px-2.5 py-2.5 font-medium">状态</th>
                    <th className="py-2.5 pl-2 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.data.items.map((o) => (
                    <tr key={o.order_id} className="border-b border-line/60 hover:bg-panel2/60">
                      <td className="py-2.5 pr-2 nums text-xs text-muted">{fmtTime(o.created_at)}</td>
                      <td className="px-2.5 py-2.5">
                        <div className="font-medium text-ink">{o.code_name ?? "—"}</div>
                        <div className="nums text-xs text-muted">{o.code}</div>
                      </td>
                      <td className="px-2.5 py-2.5">
                        <span className={`font-medium ${o.side === "buy" ? "text-up" : "text-down"}`}>
                          {SIDE_LABEL[o.side]}
                        </span>
                        <span className="ml-1.5 text-xs text-muted">{PRICE_TYPE_LABEL[o.price_type]}</span>
                      </td>
                      <td className="px-2.5 py-2.5 text-right nums">{fmtPrice(o.limit_price)}</td>
                      <td className="px-2.5 py-2.5 text-right nums">{o.qty.toLocaleString("zh-CN")}</td>
                      <td className="px-2.5 py-2.5">
                        <span className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[o.status]}`}>
                          {STATUS_LABEL[o.status]}
                        </span>
                        {o.status === "rejected" && o.reject_reason && (
                          <span className="ml-1 text-xs text-muted">({o.reject_reason})</span>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        {o.status === "pending" && (
                          <button
                            onClick={() => cancel.mutate(o.order_id)}
                            disabled={cancel.isPending}
                            className="min-h-[28px] rounded-lg border border-line px-2.5 py-0.5 text-xs font-medium text-muted hover:border-danger/50 hover:text-danger disabled:opacity-40"
                          >
                            撤单
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === "fills" &&
          (fills.isLoading ? (
            <Loading />
          ) : fills.error ? (
            <ErrorState error={fills.error} />
          ) : !fills.data?.items.length ? (
            <Empty label="暂无成交记录" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="py-2.5 pr-2 font-medium">成交日</th>
                    <th className="px-2.5 py-2.5 font-medium">股票</th>
                    <th className="px-2.5 py-2.5 font-medium">方向</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">价格</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">数量</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">金额</th>
                    <th className="py-2.5 pl-2 text-right font-medium">费用</th>
                  </tr>
                </thead>
                <tbody>
                  {fills.data.items.map((f) => (
                    <tr key={f.fill_id} className="border-b border-line/60 hover:bg-panel2/60">
                      <td className="py-2.5 pr-2 nums text-xs text-muted">{f.trade_date}</td>
                      <td className="px-2.5 py-2.5">
                        <div className="font-medium text-ink">{f.code_name ?? "—"}</div>
                        <div className="nums text-xs text-muted">{f.code}</div>
                      </td>
                      <td className={`px-2.5 py-2.5 font-medium ${f.side === "buy" ? "text-up" : "text-down"}`}>
                        {SIDE_LABEL[f.side]}
                      </td>
                      <td className="px-2.5 py-2.5 text-right nums">{fmtPrice(f.price)}</td>
                      <td className="px-2.5 py-2.5 text-right nums">{f.qty.toLocaleString("zh-CN")}</td>
                      <td className="px-2.5 py-2.5 text-right nums">{fmtMoney(f.amount)}</td>
                      <td className="py-2.5 pl-2 text-right nums text-muted">{fmtMoney(f.fee)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === "flows" &&
          (flows.isLoading ? (
            <Loading />
          ) : flows.error ? (
            <ErrorState error={flows.error} />
          ) : !flows.data?.items.length ? (
            <Empty label="暂无资金流水" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="py-2.5 pr-2 font-medium">时间</th>
                    <th className="px-2.5 py-2.5 font-medium">类型</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">金额</th>
                    <th className="py-2.5 pl-2 text-right font-medium">变动后可用</th>
                  </tr>
                </thead>
                <tbody>
                  {flows.data.items.map((f) => (
                    <tr key={f.flow_id} className="border-b border-line/60 hover:bg-panel2/60">
                      <td className="py-2.5 pr-2 nums text-xs text-muted">{fmtTime(f.created_at)}</td>
                      <td className="px-2.5 py-2.5 text-muted">{FLOW_LABEL[f.type] ?? f.type}</td>
                      <td className={`px-2.5 py-2.5 text-right nums font-medium ${signClass(f.amount)}`}>
                        {f.amount > 0 ? "+" : ""}
                        {fmtMoney(f.amount)}
                      </td>
                      <td className="py-2.5 pl-2 text-right nums">{fmtMoney(f.balance_after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
      </div>
    </section>
  );
}

// ========== 右侧粘性停靠下单台 ==========

function OrderTicket({
  accountId,
  cash,
  positions,
  prefill,
}: {
  accountId: string;
  cash: number;
  positions: PaperPosition[];
  prefill: { code: string; side: PaperOrderSide; seq: number } | null;
}) {
  const [code, setCode] = useState<string | null>(null);
  const [side, setSide] = useState<PaperOrderSide>("buy");
  const [priceType, setPriceType] = useState<PaperPriceType>("market");
  const [limitPrice, setLimitPrice] = useState("");
  const [qty, setQty] = useState("");
  const [qtyMode, setQtyMode] = useState<"qty" | "amount">("qty");
  const [amount, setAmount] = useState("");
  const place = usePlaceOrder(accountId);

  useEffect(() => {
    if (!prefill) return;
    setCode(prefill.code);
    setSide(prefill.side);
    if (prefill.side === "sell") {
      setQtyMode("qty");
      const pos = positions.find((p) => p.code === prefill.code);
      setQty(pos ? String(pos.sellable_qty) : "");
    }
  }, [prefill]); // eslint-disable-line react-hooks/exhaustive-deps

  const quotes = useQuotes(code ? [code] : []);
  const quote = quotes.data?.[0] ?? null;

  const position = code ? positions.find((p) => p.code === code) : undefined;
  const qtyNum = Number(qty);
  const amountNum = Number(amount);
  const refPrice =
    priceType === "limit" ? (limitPrice.trim() ? Number(limitPrice) : null) : (quote?.close ?? null);

  const byAmount = side === "buy" && qtyMode === "amount";
  const effectiveQty = byAmount
    ? refPrice && Number.isFinite(amountNum) && amountNum > 0
      ? Math.floor(amountNum / refPrice / 100) * 100
      : 0
    : qtyNum;
  const leftover = byAmount && refPrice && effectiveQty > 0 ? amountNum - effectiveQty * refPrice : 0;

  const estimate = useMemo(() => {
    if (!refPrice || !Number.isFinite(effectiveQty) || effectiveQty <= 0) return null;
    const turnover = effectiveQty * refPrice;
    const { fee } = estimateFee(turnover, side);
    return { amount: turnover, fee, total: side === "buy" ? turnover + fee : turnover - fee };
  }, [refPrice, effectiveQty, side]);

  const applyFraction = (fraction: number) => {
    if (side === "sell") {
      const sellable = position?.sellable_qty ?? 0;
      const target = Math.floor((sellable * fraction) / 100) * 100;
      setQtyMode("qty");
      setQty(target > 0 ? String(target) : "");
      return;
    }
    if (byAmount) {
      const budget = Math.floor((cash * fraction) / 100) * 100;
      setAmount(budget > 0 ? String(budget) : "");
    } else if (refPrice && refPrice > 0) {
      // 预留约万分之三佣金缓冲
      const maxLots = Math.floor((cash * fraction) / (refPrice * 1.0005) / 100) * 100;
      setQty(maxLots > 0 ? String(Math.min(maxLots, MAX_ORDER_QTY)) : "");
    }
  };

  const errors: string[] = [];
  if (!code) errors.push("请选择股票");
  if (byAmount) {
    if (!amount.trim()) errors.push("请输入买入金额");
    else if (!Number.isFinite(amountNum) || amountNum <= 0) errors.push("金额须为正数");
    else if (refPrice) {
      if (effectiveQty < 100) errors.push(`金额不足一手（约需 ${fmtMoney(refPrice * 100)} 元）`);
      else if (effectiveQty > MAX_ORDER_QTY) errors.push("换算数量超过单笔上限 1,000,000 股");
    }
  } else if (!qty.trim()) {
    errors.push("请输入委托数量");
  } else if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
    errors.push("数量须为正整数");
  } else {
    if (qtyNum % 100 !== 0) errors.push("数量须为 100 股的整数倍");
    if (qtyNum > MAX_ORDER_QTY) errors.push("单笔数量不超过 1,000,000 股");
  }
  if (priceType === "limit" && (!limitPrice.trim() || !(Number(limitPrice) > 0)))
    errors.push("限价单须填写大于 0 的有效限价");
  if (code && side === "sell" && Number.isInteger(qtyNum) && qtyNum > 0) {
    const sellable = position?.sellable_qty ?? 0;
    if (qtyNum > sellable) errors.push(`卖出超过可卖数量（可卖 ${sellable} 股）`);
  }
  if (code && side === "buy" && estimate && estimate.total > cash)
    errors.push("预估金额（含费用）超过可用资金");
  if (priceType === "market" && code && quote && quote.close == null)
    errors.push("暂无最新收盘价，无法按市价预估");

  const canSubmit = errors.length === 0 && estimate != null && !place.isPending;

  const submit = () => {
    if (!canSubmit || !code) return;
    place.mutate(
      {
        request_id: genRequestId(),
        code,
        side,
        price_type: priceType,
        ...(priceType === "limit" ? { limit_price: Number(limitPrice) } : {}),
        qty: effectiveQty,
      },
      {
        onSuccess: () => {
          setQty("");
          setAmount("");
        },
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h3 className="text-base font-semibold text-ink">委托下单</h3>
        <span className="nums text-xs text-muted">可用 {fmtMoney(cash)}</span>
      </div>

      {/* 买卖方向全宽双段开关 */}
      <div className="grid grid-cols-2 rounded-xl bg-panel2 p-1">
        <button
          type="button"
          aria-pressed={side === "buy"}
          onClick={() => setSide("buy")}
          className={`min-h-[36px] rounded-lg text-sm font-semibold transition ${
            side === "buy" ? "bg-upFill text-white shadow-soft" : "text-muted hover:text-ink"
          }`}
        >
          买入
        </button>
        <button
          type="button"
          aria-pressed={side === "sell"}
          onClick={() => {
            setSide("sell");
            setQtyMode("qty");
          }}
          className={`min-h-[36px] rounded-lg text-sm font-semibold transition ${
            side === "sell" ? "bg-downFill text-white shadow-soft" : "text-muted hover:text-ink"
          }`}
        >
          卖出
        </button>
      </div>

      {/* 股票搜索与实时报价回显 */}
      <div className="space-y-2">
        <SearchBox onPick={(c) => setCode(c)} placeholder="搜索股票代码或名称…" className="max-w-none" />
        {code && (
          <div className="flex items-baseline justify-between rounded-lg bg-panel2/80 px-3 py-2 text-xs">
            <span className="font-semibold text-ink">
              {quote?.code_name ?? position?.name ?? code}{" "}
              <span className="nums font-normal text-muted">{code}</span>
            </span>
            {quote?.close != null && (
              <span className="nums font-semibold text-ink">现价 {fmtPrice(quote.close)}</span>
            )}
          </div>
        )}
      </div>

      {/* 委托方式与单位 */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="inline-flex rounded-lg bg-panel2 p-0.5">
          <button
            type="button"
            onClick={() => setPriceType("market")}
            className={`min-h-[28px] rounded-md px-2.5 font-medium ${
              priceType === "market" ? "bg-panel text-clay shadow-soft" : "text-muted"
            }`}
          >
            市价
          </button>
          <button
            type="button"
            onClick={() => setPriceType("limit")}
            className={`min-h-[28px] rounded-md px-2.5 font-medium ${
              priceType === "limit" ? "bg-panel text-clay shadow-soft" : "text-muted"
            }`}
          >
            限价
          </button>
        </div>

        {side === "buy" && (
          <div className="inline-flex rounded-lg bg-panel2 p-0.5">
            <button
              type="button"
              onClick={() => setQtyMode("qty")}
              className={`min-h-[28px] rounded-md px-2.5 font-medium ${
                qtyMode === "qty" ? "bg-panel text-clay shadow-soft" : "text-muted"
              }`}
            >
              按股数
            </button>
            <button
              type="button"
              onClick={() => setQtyMode("amount")}
              className={`min-h-[28px] rounded-md px-2.5 font-medium ${
                qtyMode === "amount" ? "bg-panel text-clay shadow-soft" : "text-muted"
              }`}
            >
              按金额
            </button>
          </div>
        )}
      </div>

      {priceType === "limit" && (
        <div>
          <label htmlFor="ticket-limit-price" className="mb-1 block text-xs text-muted">
            委托限价（元）
          </label>
          <input
            id="ticket-limit-price"
            value={limitPrice}
            onChange={(e) => setLimitPrice(e.target.value)}
            type="number"
            min={0}
            step="0.01"
            placeholder="输入限价"
            className="min-h-[40px] w-full rounded-xl border border-line bg-panel px-3 py-2 text-sm nums text-ink outline-none focus:border-clay"
          />
        </div>
      )}

      {/* 数量/金额输入 + 快捷仓位按钮 */}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between text-xs text-muted">
          <label htmlFor="ticket-qty-input">{byAmount ? "买入金额（元）" : "委托数量（股）"}</label>
          {side === "sell" && position && (
            <span className="nums">可卖 {position.sellable_qty.toLocaleString("zh-CN")} 股</span>
          )}
        </div>
        <input
          id="ticket-qty-input"
          value={byAmount ? amount : qty}
          onChange={(e) => (byAmount ? setAmount(e.target.value) : setQty(e.target.value))}
          type="number"
          min={byAmount ? 0 : 100}
          step={100}
          placeholder={byAmount ? "如 50000" : "100 的整数倍"}
          className="min-h-[40px] w-full rounded-xl border border-line bg-panel px-3 py-2 text-sm nums text-ink outline-none focus:border-clay"
        />
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { label: "1/4 仓", f: 0.25 },
            { label: "1/2 仓", f: 0.5 },
            { label: "全仓", f: 1 },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={() => applyFraction(btn.f)}
              disabled={!code || (side === "buy" && !byAmount && !refPrice)}
              className="min-h-[30px] rounded-lg border border-line bg-panel2/70 text-xs font-medium text-muted transition hover:border-clay/50 hover:text-ink disabled:opacity-40"
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* 预估成交摘要 */}
      {estimate && (
        <div className="space-y-1 border-y border-line py-3 text-xs">
          <div className="flex justify-between">
            <span className="text-muted">预估{side === "buy" ? "买入总额" : "卖出到账"}</span>
            <span className="nums font-semibold text-ink">{fmtMoney(estimate.total)} 元</span>
          </div>
          <div className="flex justify-between text-muted">
            <span>
              {byAmount ? `换算 ${effectiveQty.toLocaleString("zh-CN")} 股 · ` : ""}成交额 / 预估费用
            </span>
            <span className="nums">
              {fmtMoney(estimate.amount)} / {fmtMoney(estimate.fee)}
            </span>
          </div>
          {byAmount && leftover > 0 && (
            <div className="nums text-muted">零头 {fmtMoney(leftover)} 元不足一手，不会冻结</div>
          )}
        </div>
      )}

      {errors.length > 0 && code && (
        <ul role="alert" className="space-y-1 rounded-xl border border-danger/25 bg-danger/10 px-3 py-2 text-xs text-danger">
          {errors.map((e) => (
            <li key={e} className="flex items-center gap-1.5">
              <IconAlert size={13} className="shrink-0" />
              <span>{e}</span>
            </li>
          ))}
        </ul>
      )}
      {place.error && <ErrorState error={place.error} />}
      {place.isSuccess && !place.isPending && (
        <p role="status" className="text-xs font-medium text-clay">
          委托已提交，将于下一交易日按收盘价撮合。
        </p>
      )}

      <button
        onClick={submit}
        disabled={!canSubmit}
        className={`min-h-[44px] w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
          side === "buy" ? "bg-upFill hover:opacity-90" : "bg-downFill hover:opacity-90"
        }`}
      >
        {place.isPending ? "提交中…" : `${SIDE_LABEL[side]}下单`}
      </button>
    </div>
  );
}
