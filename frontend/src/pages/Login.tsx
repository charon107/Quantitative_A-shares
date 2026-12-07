// 登录页：非对称双栏编辑式布局（左栏模拟交易特性导览 + 右栏沉浸式表单，无厚重卡片套壳）
import { useState, type FormEvent } from "react";
import { login } from "../api/auth";
import { useStatus } from "../api/client";
import { IconAlert, IconCandles, IconPulse, IconWallet } from "../components/Icons";
import { fmtInt } from "../lib/format";

const HIGHLIGHTS = [
  {
    icon: IconWallet,
    title: "多账户独立账簿",
    desc: "支持创建多个虚拟资金账户，独立跟踪净值曲线、仓位结构与可用资金。",
  },
  {
    icon: IconCandles,
    title: "盘后收盘价自动撮合",
    desc: "委托按次日收盘价自动成交，计提万 2.5 佣金与卖出印花税，贴近真实摩擦成本。",
  },
  {
    icon: IconPulse,
    title: "全链路绩效归因",
    desc: "完整记录委托、成交与资金流水，实时计算区间收益、胜率与最大回撤。",
  },
];

export function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const status = useStatus();

  const valid = username.trim().length > 0 && password.length > 0 && !busy;

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败，请稍后再试");
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-8.5rem)] items-center py-6 lg:py-10">
      <div className="mx-auto grid w-full max-w-5xl gap-12 lg:grid-cols-12 lg:items-center lg:gap-0">
        {/* 左栏：编辑式产品导览 */}
        <div className="space-y-8 lg:col-span-7 lg:pr-14">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-clay/10 px-3 py-1 text-xs font-medium text-clay">
              <span className="h-1.5 w-1.5 rounded-full bg-clay" aria-hidden />
              <span>模拟交易系统 · Paper Trading</span>
            </div>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
              在真实 A 股行情中
              <br />
              零风险验证交易策略
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-muted">
              仅模拟交易模块需要账号验证；全市场大盘概览、排行榜、个股研究与财报日历均免登录开放访问。
            </p>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-4 py-4">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-panel2 text-clay">
                    <Icon size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-ink">{item.title}</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {status.data && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                行情已更新至 <strong className="nums font-medium text-ink">{status.data.latest_date ?? "—"}</strong>
              </span>
              <span aria-hidden className="text-line">·</span>
              <span>
                覆盖 <strong className="nums font-medium text-ink">{fmtInt(status.data.n_codes)}</strong> 只沪深主板股票
              </span>
            </div>
          )}
        </div>

        {/* 右栏：竖向细线分隔的极简登录表单 */}
        <div className="lg:col-span-5 lg:border-l lg:border-line lg:pl-14">
          <div className="mb-7">
            <h3 className="text-xl font-semibold tracking-tight text-ink">账号登录</h3>
            <p className="mt-1 text-xs text-muted">输入模拟盘账号密码以进入持仓与委托工作台</p>
          </div>

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label htmlFor="login-username" className="mb-1.5 block text-xs font-medium text-muted">
                用户名
              </label>
              <input
                id="login-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
                placeholder="请输入用户名"
                className="min-h-[44px] w-full rounded-xl border border-line bg-panel px-4 py-2.5 text-sm text-ink placeholder:text-muted outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="login-password" className="text-xs font-medium text-muted">
                  密码
                </label>
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="text-xs text-muted transition hover:text-ink"
                >
                  {showPwd ? "隐藏" : "显示"}
                </button>
              </div>
              <input
                id="login-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type={showPwd ? "text" : "password"}
                autoComplete="current-password"
                placeholder="请输入密码"
                className="min-h-[44px] w-full rounded-xl border border-line bg-panel px-4 py-2.5 text-sm text-ink placeholder:text-muted outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs text-danger"
              >
                <IconAlert size={15} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!valid}
              className="min-h-[44px] w-full rounded-xl bg-accentFill px-4 py-2.5 text-sm font-medium text-white transition hover:bg-clayDark active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "登录中…" : "登录模拟盘"}
            </button>
          </form>

          <p className="mt-6 border-t border-line pt-4 text-[11px] leading-relaxed text-muted">
            模拟盘成交基于前复权日线收盘价撮合，仅供策略回测与练习参考，不构成任何投资建议。
          </p>
        </div>
      </div>
    </div>
  );
}
