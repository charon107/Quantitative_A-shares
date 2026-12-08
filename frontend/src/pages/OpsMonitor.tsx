// 独立运维监控控制台（路径 /ops，仅 admin 角色可访问，不出现在主站导航中）
import { useState, type FormEvent } from "react";
import { login, logout, useAuthState } from "../api/auth";
import { useDispatchWorkflow, useOpsMonitor, useOpsWorkflows } from "../api/client";
import type { OpsWorkflowItem } from "../api/types";
import { IconAlert, IconCheck, IconMoon, IconSun } from "../components/Icons";
import { ErrorState, Loading } from "../components/States";
import { fmtInt } from "../lib/format";
import { setTheme, useThemeMode } from "../lib/theme";

const RUN_STATUS_META: Record<string, { label: string; cls: string }> = {
  success: { label: "成功", cls: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" },
  failure: { label: "失败", cls: "bg-danger/12 text-danger" },
  cancelled: { label: "已取消", cls: "bg-panel2 text-muted" },
  in_progress: { label: "运行中", cls: "bg-clay/15 text-clay" },
  queued: { label: "排队中", cls: "bg-amber/15 text-amber" },
};

function fmtUptime(sec: number | null | undefined): string {
  if (sec == null || sec < 0) return "—";
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d} 天 ${h} 小时`;
  if (h > 0) return `${h} 小时 ${m} 分`;
  return `${m} 分钟`;
}

function fmtSize(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(mb >= 10 ? 1 : 2)} MB`;
}

function barTone(pct: number | null | undefined): string {
  if (pct == null) return "bg-clay";
  if (pct >= 85) return "bg-danger";
  if (pct >= 70) return "bg-amber";
  return "bg-emerald-500";
}

function textTone(pct: number | null | undefined): string {
  if (pct == null) return "text-ink";
  if (pct >= 85) return "text-danger";
  if (pct >= 70) return "text-amber";
  return "text-emerald-600 dark:text-emerald-400";
}

export function OpsMonitor({ sessionReady }: { sessionReady: boolean }) {
  const loggedIn = useAuthState();
  const theme = useThemeMode();
  const q = useOpsMonitor(sessionReady && loggedIn);

  const isForbidden =
    q.error instanceof Error && (q.error.message.startsWith("403") || q.error.message.includes("FORBIDDEN"));
  const isUnauth =
    q.error instanceof Error && q.error.message.startsWith("401");

  return (
    <div className="min-h-screen bg-cream text-ink">
      {/* 独立运维顶栏 */}
      <header className="glass-bar sticky top-0 z-30 border-b">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <img
              src="/brand-logo.svg"
              alt="观澜投研"
              className="h-8 w-8 rounded-lg object-cover shadow-soft ring-1 ring-black/10 dark:ring-white/10"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-ink">观澜投研 · 运维监控中心</h1>
                <span className="rounded-md bg-clay/12 px-2 py-0.5 text-[11px] font-medium text-clay">
                  OPS / ADMIN
                </span>
              </div>
              <p className="text-[11px] text-muted">独立运维路径 /ops · 仅管理员可访问 · 每 15 秒自动采样</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {loggedIn && q.data && (
              <button
                type="button"
                onClick={() => void q.refetch()}
                disabled={q.isFetching}
                className="min-h-[34px] rounded-xl border border-line bg-panel px-3 py-1.5 text-xs font-medium text-ink transition hover:border-clay/50 hover:text-clay disabled:opacity-50"
              >
                {q.isFetching ? "刷新中…" : "立即采样"}
              </button>
            )}
            <div
              role="group"
              aria-label="切换主题"
              className="inline-flex items-center rounded-xl border border-line bg-panel2 p-0.5 shadow-soft"
            >
              <button
                type="button"
                onClick={() => setTheme("light")}
                aria-pressed={theme === "light"}
                aria-label="浅色主题"
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                  theme === "light" ? "bg-panel text-clay shadow-soft" : "text-muted hover:text-ink"
                }`}
              >
                <IconSun size={14} />
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                aria-pressed={theme === "dark"}
                aria-label="深色主题"
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                  theme === "dark" ? "bg-panel text-clay shadow-soft" : "text-muted hover:text-ink"
                }`}
              >
                <IconMoon size={14} />
              </button>
            </div>
            <a
              href="/"
              className="min-h-[34px] inline-flex items-center rounded-xl border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted transition hover:border-clay/50 hover:text-ink"
            >
              返回主站
            </a>
            {loggedIn && (
              <button
                type="button"
                onClick={() => void logout()}
                className="min-h-[34px] rounded-xl border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted transition hover:border-danger/50 hover:text-danger"
              >
                退出登录
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
        {!sessionReady ? (
          <Loading label="正在验证运维身份…" />
        ) : !loggedIn || isUnauth ? (
          <OpsLogin />
        ) : isForbidden ? (
          <div className="mx-auto max-w-md py-16 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-danger/10 text-danger">
              <IconAlert size={24} />
            </div>
            <h2 className="text-xl font-semibold text-ink">无权访问运维监控中心</h2>
            <p className="mt-2 text-sm text-muted">
              当前登录账号不具备 <code className="rounded bg-panel2 px-1.5 py-0.5 text-xs">admin</code> 运维管理员角色，访问已被拦截并写入审计日志。
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void logout()}
                className="rounded-xl bg-accentFill px-4 py-2 text-sm font-medium text-white transition hover:bg-clayDark"
              >
                切换管理员账号
              </button>
              <a
                href="/"
                className="rounded-xl border border-line bg-panel px-4 py-2 text-sm font-medium text-ink transition hover:border-clay/50"
              >
                返回主站
              </a>
            </div>
          </div>
        ) : q.isLoading ? (
          <Loading label="正在采集服务器存储与运行指标…" />
        ) : q.error ? (
          <ErrorState error={q.error} />
        ) : q.data ? (
          <MonitorBody data={q.data} />
        ) : null}
      </main>
    </div>
  );
}

function OpsLogin() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const valid = username.trim().length > 0 && password.length > 0 && !busy;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败，请检查账号密码");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md pt-10">
      <div className="mb-7">
        <div className="inline-flex items-center gap-2 rounded-full bg-clay/10 px-3 py-1 text-xs font-medium text-clay">
          <span>受限运维入口</span>
        </div>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-ink">运维管理员登录</h2>
        <p className="mt-1.5 text-sm text-muted">
          请使用具备 <code className="rounded bg-panel2 px-1 py-0.5 text-xs">admin</code> 角色的账号登录，以查看磁盘容量、数据库与实时热层监控。
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="ops-user" className="mb-1.5 block text-xs font-medium text-muted">
            管理员账号
          </label>
          <input
            id="ops-user"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoFocus
            placeholder="请输入 admin 用户名"
            className="min-h-[44px] w-full rounded-xl border border-line bg-panel px-4 py-2.5 text-sm text-ink outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
          />
        </div>
        <div>
          <label htmlFor="ops-pwd" className="mb-1.5 block text-xs font-medium text-muted">
            密码
          </label>
          <input
            id="ops-pwd"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="请输入密码"
            className="min-h-[44px] w-full rounded-xl border border-line bg-panel px-4 py-2.5 text-sm text-ink outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
          />
        </div>
        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs text-danger">
            <IconAlert size={15} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <button
          type="submit"
          disabled={!valid}
          className="min-h-[44px] w-full rounded-xl bg-accentFill px-4 py-2.5 text-sm font-medium text-white transition hover:bg-clayDark disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "验证中…" : "进入运维监控中心"}
        </button>
      </form>
    </div>
  );
}

function MonitorBody({ data }: { data: NonNullable<ReturnType<typeof useOpsMonitor>["data"]> }) {
  const maxTableRows = Math.max(1, ...data.tables.map((t) => t.rows));

  return (
    <div className="space-y-10">
      {/* 顶部实时采样摘要 */}
      <section className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div className="flex items-center gap-3">
          <span className="relative flex h-2.5 w-2.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </span>
          <div>
            <div className="text-base font-semibold text-ink">系统与存储监控在线</div>
            <div className="nums text-xs text-muted">
              最近采样：{data.collected_at} CST · 运维操作员：{data.operator}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {data.realtime.is_trading && data.realtime.is_realtime_active ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 font-medium text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              盘中实时热层运行中（{data.realtime.n_quotes} 只 · {data.realtime.updated_at}）
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-panel2 px-3 py-1 font-medium text-muted">
              实时热层：{data.realtime.is_realtime_active ? `已缓存终盘 ${data.realtime.trade_date}` : "休市待机"}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-clay/12 px-3 py-1 font-medium text-clay">
            <IconCheck size={13} />
            Redis {data.redis.available ? `${data.redis.used_memory_human ?? "—"} · ${data.redis.total_keys} keys` : "未连接"}
          </span>
        </div>
      </section>

      {/* 核心硬件与存储容量监控（3 列大号可视化容量条） */}
      <section className="grid gap-8 border-b border-line pb-8 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-line">
        {/* 磁盘存储余量 */}
        <div className="lg:pr-8">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-muted">磁盘存储剩余（挂载点 {data.disk.mount}）</span>
            <span className={`nums text-xs font-semibold ${textTone(data.disk.used_pct)}`}>
              已用 {data.disk.used_pct}%
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="nums text-3xl font-semibold tracking-tight text-ink">
              {data.disk.free_gb.toFixed(2)} GB
            </span>
            <span className="text-xs text-muted">可用</span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-panel2">
            <div
              className={`h-full rounded-full transition-all ${barTone(data.disk.used_pct)}`}
              style={{ width: `${Math.min(100, data.disk.used_pct)}%` }}
            />
          </div>
          <div className="nums mt-2 flex justify-between text-xs text-muted">
            <span>已用 {data.disk.used_gb.toFixed(2)} GB</span>
            <span>总容量 {data.disk.total_gb.toFixed(2)} GB</span>
          </div>
        </div>

        {/* 主机内存 */}
        <div className="lg:px-8">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-muted">服务器内存</span>
            <span className={`nums text-xs font-semibold ${textTone(data.memory.used_pct)}`}>
              {data.memory.used_pct != null ? `已用 ${data.memory.used_pct}%` : "非 Linux 主机"}
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="nums text-3xl font-semibold tracking-tight text-ink">
              {data.memory.available_mb != null ? fmtSize(data.memory.available_mb) : "—"}
            </span>
            <span className="text-xs text-muted">可用</span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-panel2">
            <div
              className={`h-full rounded-full transition-all ${barTone(data.memory.used_pct)}`}
              style={{ width: `${Math.min(100, data.memory.used_pct ?? 0)}%` }}
            />
          </div>
          <div className="nums mt-2 flex justify-between text-xs text-muted">
            <span>已用 {data.memory.used_mb != null ? fmtSize(data.memory.used_mb) : "—"}</span>
            <span>总内存 {data.memory.total_mb != null ? fmtSize(data.memory.total_mb) : "—"}</span>
          </div>
        </div>

        {/* CPU 负载与运行时长 */}
        <div className="lg:pl-8">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-muted">CPU 负载与服务运行</span>
            <span className="nums text-xs text-muted">{data.cpu.cores} vCPU</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="nums text-3xl font-semibold tracking-tight text-ink">
              {data.cpu.load_1m != null ? data.cpu.load_1m.toFixed(2) : "—"}
            </span>
            <span className="text-xs text-muted">1 分钟负载</span>
          </div>
          <div className="nums mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <span>5m: {data.cpu.load_5m ?? "—"}</span>
            <span>15m: {data.cpu.load_15m ?? "—"}</span>
          </div>
          <div className="nums mt-2 flex justify-between text-xs text-muted">
            <span>API 进程运行 {fmtUptime(data.cpu.process_uptime_sec)}</span>
            <span>主机运行 {fmtUptime(data.cpu.uptime_sec)}</span>
          </div>
        </div>
      </section>

      {/* 数据新鲜度 4 列指标带 */}
      <section className="grid grid-cols-2 gap-y-6 border-b border-line pb-8 lg:grid-cols-4 lg:divide-x lg:divide-line">
        <div className="pr-4">
          <div className="text-xs font-medium text-muted">DuckDB 最新日线</div>
          <div className="nums mt-1.5 text-2xl font-semibold text-clay">
            {data.freshness.kline_latest_date ?? "—"}
          </div>
          <div className="nums mt-1 text-xs text-muted">
            起始 {data.freshness.kline_start_date ?? "—"} · {fmtInt(data.freshness.n_codes)} 只
          </div>
        </div>
        <div className="lg:px-8">
          <div className="text-xs font-medium text-muted">财报日历最新公告日</div>
          <div className="nums mt-1.5 text-2xl font-semibold text-ink">
            {data.freshness.earnings_latest_date ?? "—"}
          </div>
          <div className="mt-1 text-xs text-muted">全年每日 19:32 增量追踪</div>
        </div>
        <div className="pr-4 lg:px-8">
          <div className="text-xs font-medium text-muted">Redis 缓存占用</div>
          <div className="nums mt-1.5 text-2xl font-semibold text-ink">
            {data.redis.used_memory_human ?? "—"}
          </div>
          <div className="nums mt-1 text-xs text-muted">
            峰值 {data.redis.peak_memory_human ?? "—"} · {fmtInt(data.redis.total_keys)} 个键
          </div>
        </div>
        <div className="lg:pl-8">
          <div className="text-xs font-medium text-muted">最近日线入库时间</div>
          <div className="nums mt-1.5 text-lg font-semibold text-ink">
            {data.freshness.ingest_state_updated_at ?? "—"}
          </div>
          <div className="mt-1 text-xs text-muted">来源：ingest_state.json mtime</div>
        </div>
      </section>

      {/* 主体双栏：左 7 列 DuckDB 表行数分布 + 右 5 列核心存储文件体积与调度管道 */}
      <section className="grid gap-10 lg:grid-cols-12 lg:gap-0 lg:divide-x lg:divide-line">
        <div className="lg:col-span-7 lg:pr-10">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-ink">DuckDB 数据表容量分布</h2>
            <span className="nums text-xs text-muted">K 线总计 {fmtInt(data.freshness.n_rows)} 行</span>
          </div>
          <div className="divide-y divide-line border-y border-line">
            {data.tables.map((t) => {
              const pct = Math.max(t.rows > 0 ? 1.5 : 0, (t.rows / maxTableRows) * 100);
              return (
                <div key={t.table} className="py-3">
                  <div className="flex items-baseline justify-between gap-4 text-sm">
                    <span className="font-medium text-ink">{t.label}</span>
                    <span className="nums font-semibold text-ink">{fmtInt(t.rows)} 行</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-panel2">
                    <div className="h-full rounded-full bg-clay/80" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-8 lg:col-span-5 lg:pl-10">
          <div>
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-base font-semibold text-ink">核心文件存储占用</h2>
              <span className="text-xs text-muted">服务器本地路径</span>
            </div>
            <div className="divide-y divide-line border-y border-line text-sm">
              {data.storage_files.map((f) => (
                <div key={f.name} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-ink">{f.name}</div>
                    <div className="nums text-xs text-muted">
                      {f.updated_at ? `更新于 ${f.updated_at}` : "文件不存在"}
                    </div>
                  </div>
                  <span className="nums shrink-0 font-semibold text-ink">
                    {f.exists ? fmtSize(f.size_mb) : "—"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="mb-3 text-base font-semibold text-ink">盘中实时热层说明</h2>
            <div className="divide-y divide-line border-y border-line text-xs">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="font-medium text-ink">交易时段全市场快照</span>
                <span className="nums text-right text-muted">09:15–15:05 每 15s（腾讯 → Redis）</span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="font-medium text-ink">个股/自选按需刷新</span>
                <span className="nums text-right text-muted">5s 内热缓存（无感切回 DuckDB）</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* GitHub Actions 运维操作台 */}
      <WorkflowsPanel />
    </div>
  );
}

function fmtElapsed(sec: number | null | undefined): string {
  if (sec == null || sec < 0) return "";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}分${String(s).padStart(2, "0")}秒` : `${s}秒`;
}

function WorkflowsPanel() {
  const [startingIds, setStartingIds] = useState<Record<string, number>>({});
  const hasStarting = Object.keys(startingIds).length > 0;
  const wfQ = useOpsWorkflows(true, hasStarting);
  const dispatch = useDispatchWorkflow();
  const [openParams, setOpenParams] = useState<Record<string, boolean>>({});
  const [formVals, setFormVals] = useState<Record<string, Record<string, string | boolean>>>({});
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string; url?: string } | null>(null);

  const setField = (wfId: string, name: string, val: string | boolean) => {
    setFormVals((prev) => ({
      ...prev,
      [wfId]: { ...(prev[wfId] ?? {}), [name]: val },
    }));
  };

  const trigger = (wf: OpsWorkflowItem) => {
    if (wf.dangerous && confirmId !== wf.id) {
      setConfirmId(wf.id);
      return;
    }
    setConfirmId(null);
    setFeedback(null);
    const inputs = formVals[wf.id] ?? {};
    dispatch.mutate(
      { workflowId: wf.id, inputs },
      {
        onSuccess: (res) => {
          const startedAt = Date.now();
          setStartingIds((prev) => ({ ...prev, [wf.id]: startedAt }));
          // 20 秒后清除本地「启动中」占位，由 GitHub 实时运行态接管
          setTimeout(() => {
            setStartingIds((prev) => {
              if (prev[wf.id] !== startedAt) return prev;
              const next = { ...prev };
              delete next[wf.id];
              return next;
            });
          }, 20_000);
          setFeedback({
            ok: true,
            text: `已触发「${wf.name}」，正在同步 GitHub Actions 实时执行进度…`,
            url: res.actions_url,
          });
        },
        onError: (err) => {
          setFeedback({
            ok: false,
            text: err instanceof Error ? err.message : "触发失败",
          });
        },
      },
    );
  };

  return (
    <section className="border-t border-line pt-8">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">GitHub Actions 运维操作台</h2>
          <p className="mt-0.5 text-xs text-muted">
            直接从运维面板触发全部 7 条 CI/CD 与数据流水线，实时同步最近一次运行状态（所有操作均记录审计日志）
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {wfQ.data && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium ${
                wfQ.data.dispatch_configured
                  ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                  : "bg-amber/15 text-amber"
              }`}
            >
              {wfQ.data.dispatch_configured ? "远程触发已就绪" : "待配置 GITHUB_ACTIONS_TOKEN"}
            </span>
          )}
          <button
            type="button"
            onClick={() => void wfQ.refetch()}
            disabled={wfQ.isFetching}
            className="rounded-lg border border-line bg-panel px-2.5 py-1 text-xs font-medium text-muted transition hover:text-ink disabled:opacity-50"
          >
            {wfQ.isFetching ? "同步中…" : "刷新状态"}
          </button>
        </div>
      </div>

      {wfQ.data && !wfQ.data.dispatch_configured && (
        <div className="mb-4 rounded-xl border border-amber/30 bg-amber/10 px-4 py-3 text-xs text-ink">
          <strong className="font-semibold text-amber">首次启用按钮触发需配置令牌：</strong>
          在服务器 <code className="rounded bg-panel px-1.5 py-0.5">.env</code> 或 systemd 环境变量中写入{" "}
          <code className="rounded bg-panel px-1.5 py-0.5">GITHUB_ACTIONS_TOKEN=ghp_...</code>
          （GitHub Fine-grained PAT，授予本仓库 <code className="rounded bg-panel px-1.5 py-0.5">Actions: Read and write</code> 权限）并重启{" "}
          <code className="rounded bg-panel px-1.5 py-0.5">api.service</code> 即可生效。
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs ${
            feedback.ok
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-danger/30 bg-danger/10 text-danger"
          }`}
        >
          <span>{feedback.text}</span>
          {feedback.url && (
            <a
              href={feedback.url}
              target="_blank"
              rel="noreferrer"
              className="font-medium underline underline-offset-2"
            >
              前往 GitHub 查看进度 →
            </a>
          )}
        </div>
      )}

      {wfQ.isLoading ? (
        <Loading label="加载 GitHub Actions 列表…" />
      ) : wfQ.error ? (
        <ErrorState error={wfQ.error} />
      ) : (
        <div className="divide-y divide-line border-y border-line">
          {(wfQ.data?.workflows ?? []).map((wf) => {
            const run = wf.last_run;
            const statusKey = run ? (run.status === "completed" ? (run.conclusion ?? "cancelled") : run.status) : null;
            const badge = statusKey ? RUN_STATUS_META[statusKey] : null;
            const hasInputs = wf.inputs.length > 0;
            const showParams = Boolean(openParams[wf.id]);
            const isBusy = dispatch.isPending && dispatch.variables?.workflowId === wf.id;
            const isRunning = run?.status === "queued" || run?.status === "in_progress";
            const isStarting = Boolean(startingIds[wf.id]);
            const showProgress = isRunning || isStarting;
            const prog = run?.progress;
            const pct = isRunning ? (prog?.progress_pct ?? (run?.status === "queued" ? 6 : 15)) : 5;
            const stepText = isRunning
              ? prog?.current_step || (run?.status === "queued" ? "排队中，等待 GitHub Runner 分配…" : "运行中…")
              : "已发送触发指令，等待 GitHub Actions 创建任务…";

            return (
              <div key={wf.id} className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-panel2 px-2 py-0.5 text-[11px] font-medium text-muted">
                        {wf.category}
                      </span>
                      <a
                        href={wf.html_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-semibold text-ink transition hover:text-clay"
                      >
                        {wf.name}
                      </a>
                      <code className="text-[11px] text-muted">{wf.id}</code>
                      {wf.dangerous && (
                        <span className="rounded-md bg-danger/10 px-1.5 py-0.5 text-[10px] font-medium text-danger">
                          高耗时 / 重建
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{wf.description}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      <span>周期：{wf.schedule}</span>
                      {run && badge ? (
                        <a
                          href={run.html_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          <span>最近执行：</span>
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="nums">{run.created_at}</span>
                        </a>
                      ) : (
                        <span>最近执行：暂无记录</span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {hasInputs && (
                      <button
                        type="button"
                        onClick={() => setOpenParams((p) => ({ ...p, [wf.id]: !p[wf.id] }))}
                        className="min-h-[34px] rounded-xl border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted transition hover:border-clay/50 hover:text-ink"
                      >
                        {showParams ? "收起参数" : "填写参数"}
                      </button>
                    )}
                    {confirmId === wf.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => trigger(wf)}
                          disabled={isBusy}
                          className="min-h-[34px] rounded-xl bg-danger px-3 py-1.5 text-xs font-medium text-white transition hover:opacity-90 disabled:opacity-50"
                        >
                          {isBusy ? "触发中…" : "确认执行"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="min-h-[34px] rounded-xl border border-line bg-panel px-2.5 py-1.5 text-xs text-muted hover:text-ink"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => trigger(wf)}
                        disabled={isBusy}
                        className={`min-h-[34px] rounded-xl px-3.5 py-1.5 text-xs font-medium transition active:scale-[0.98] disabled:opacity-50 ${
                          wf.dangerous
                            ? "border border-danger/40 bg-danger/10 text-danger hover:bg-danger/15"
                            : "bg-accentFill text-white hover:bg-clayDark"
                        }`}
                      >
                        {isBusy ? "触发中…" : "触发执行"}
                      </button>
                    )}
                  </div>
                </div>

                {showProgress && (
                  <div className="mt-3 rounded-xl border border-clay/25 bg-clay/5 px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2 font-medium text-ink">
                        <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-clay/75" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-clay" />
                        </span>
                        <span className="truncate">{stepText}</span>
                      </span>
                      <span className="nums flex shrink-0 items-center gap-2.5 text-muted">
                        {prog && prog.total_steps > 0 && (
                          <span>
                            {prog.completed_steps}/{prog.total_steps} 步 · <strong className="text-clay">{pct}%</strong>
                          </span>
                        )}
                        {prog?.elapsed_sec != null && <span>已耗时 {fmtElapsed(prog.elapsed_sec)}</span>}
                        {run?.html_url && (
                          <a
                            href={run.html_url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-clay hover:underline"
                          >
                            实时日志 →
                          </a>
                        )}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-panel2">
                      <div
                        className="h-full rounded-full bg-clay transition-all duration-500"
                        style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                      />
                    </div>
                  </div>
                )}

                {hasInputs && showParams && (
                  <div className="mt-3 grid gap-3 rounded-xl border border-line bg-panel2/50 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
                    {wf.inputs.map((spec) => {
                      const val = formVals[wf.id]?.[spec.name];
                      if (spec.type === "boolean") {
                        return (
                          <label key={spec.name} className="flex items-center gap-2 text-xs text-ink">
                            <input
                              type="checkbox"
                              checked={Boolean(val ?? spec.default)}
                              onChange={(e) => setField(wf.id, spec.name, e.target.checked)}
                              className="h-4 w-4 rounded border-line accent-clay"
                            />
                            <span>{spec.label}</span>
                          </label>
                        );
                      }
                      return (
                        <div key={spec.name}>
                          <label className="mb-1 block text-[11px] font-medium text-muted">
                            {spec.label}
                            {spec.required && <span className="ml-0.5 text-danger">*</span>}
                          </label>
                          <input
                            value={String(val ?? "")}
                            onChange={(e) => setField(wf.id, spec.name, e.target.value)}
                            placeholder={spec.placeholder}
                            className="min-h-[34px] w-full rounded-lg border border-line bg-panel px-2.5 py-1 text-xs text-ink outline-none focus:border-clay"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
