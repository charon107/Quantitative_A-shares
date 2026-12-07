// 登录页：用户名密码 → /api/auth/login。
// 登录成功后 Access Token 存内存、Refresh Cookie 由后端下发，
// App 的 useAuthState 订阅到变化即自动切换到模拟盘页。
import { useState, type FormEvent } from "react";
import { login } from "../api/auth";
import { Card, CardHeader } from "../components/Card";
import { IconAlert } from "../components/Icons";

export function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    <div className="mx-auto max-w-md pt-6 sm:pt-10">
      <Card>
        <CardHeader title="登录模拟盘" subtitle="仅模拟交易需要账号验证，行情与财报数据免登录访问" />
        <form onSubmit={submit} className="space-y-4 px-5 pb-6">
          <div>
            <label htmlFor="login-username" className="mb-1.5 block text-[13px] font-medium text-muted">
              用户名
            </label>
            <input
              id="login-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              placeholder="请输入用户名"
              className="min-h-[42px] w-full rounded-xl border border-line bg-panel px-4 py-2.5 text-sm text-ink placeholder:text-muted shadow-soft outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-[13px] font-medium text-muted">
              密码
            </label>
            <input
              id="login-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              autoComplete="current-password"
              placeholder="请输入密码"
              className="min-h-[42px] w-full rounded-xl border border-line bg-panel px-4 py-2.5 text-sm text-ink placeholder:text-muted shadow-soft outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
            />
          </div>
          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-xs text-danger">
              <IconAlert size={15} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={!valid}
            className="min-h-[44px] w-full rounded-xl bg-accentFill px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-clayDark active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "登录中…" : "登录"}
          </button>
        </form>
      </Card>
    </div>
  );
}
