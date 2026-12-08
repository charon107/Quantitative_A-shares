import { useEffect, useState } from "react";
import { Overview } from "./pages/Overview";
import { StockQuery } from "./pages/StockQuery";
import { Favorites } from "./pages/Favorites";
import { EarningsCalendar } from "./pages/EarningsCalendar";
import { Rankings } from "./pages/Rankings";
import { Screening } from "./pages/Screening";
import { MaDuration } from "./pages/MaDuration";
import { PaperTrade } from "./pages/PaperTrade";
import { Status } from "./pages/Status";
import { Login } from "./pages/Login";
import { useRealtimeStatus, useStatus } from "./api/client";
import { logout, tryRestoreSession, useAuthState } from "./api/auth";
import { Loading } from "./components/States";
import { SearchBox } from "./components/SearchBox";
import { useFavorites } from "./lib/favorites";
import { setTheme, useThemeMode } from "./lib/theme";
import {
  IconClose,
  IconMenu,
  IconMoon,
  IconSidebar,
  IconSun,
} from "./components/Icons";

type PageKey =
  | "overview"
  | "stock"
  | "favorites"
  | "earnings"
  | "rankings"
  | "screening"
  | "maDuration"
  | "paper"
  | "status";

interface NavItem {
  key: PageKey;
  label: string;
  shortLabel: string;
  iconSrc: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "市场行情",
    items: [
      { key: "overview", label: "大盘概览", shortLabel: "概览", iconSrc: "/nav-icons/overview.svg" },
      { key: "rankings", label: "排行榜", shortLabel: "排行", iconSrc: "/nav-icons/rankings.svg" },
      { key: "earnings", label: "财报日历", shortLabel: "财报", iconSrc: "/nav-icons/earnings.svg" },
    ],
  },
  {
    title: "个股研究",
    items: [
      { key: "stock", label: "个股查询", shortLabel: "个股", iconSrc: "/nav-icons/stock.svg" },
      { key: "favorites", label: "我的收藏", shortLabel: "收藏", iconSrc: "/nav-icons/favorites.svg" },
    ],
  },
  {
    title: "量化策略",
    items: [
      { key: "screening", label: "基本面选股", shortLabel: "选股", iconSrc: "/nav-icons/screening.svg" },
      { key: "maDuration", label: "多头时长", shortLabel: "时长", iconSrc: "/nav-icons/maDuration.svg" },
    ],
  },
  {
    title: "交易与系统",
    items: [
      { key: "paper", label: "模拟盘", shortLabel: "模拟盘", iconSrc: "/nav-icons/paper.svg" },
      { key: "status", label: "数据状态", shortLabel: "状态", iconSrc: "/nav-icons/status.svg" },
    ],
  },
];

const ALL_PAGES = NAV_GROUPS.flatMap((g) => g.items);

// 移动端底栏保留 5 个高频一级入口（tab-bars.md › Best practices: 避免超过 5 个导致溢出）
const MOBILE_TAB_KEYS: PageKey[] = ["overview", "stock", "earnings", "screening", "paper"];
const MOBILE_TABS = MOBILE_TAB_KEYS.map((k) => ALL_PAGES.find((p) => p.key === k)!);

interface Focus {
  start: string;
  end: string;
}

export default function App() {
  const [page, setPage] = useState<PageKey>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [queryCode, setQueryCode] = useState<string | null>(null);
  const [queryFocus, setQueryFocus] = useState<Focus | null>(null);
  const [queryFrom, setQueryFrom] = useState<PageKey | null>(null);
  const [maDurationPick, setMaDurationPick] = useState<number | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const status = useStatus();
  const rtStatus = useRealtimeStatus();
  const loggedIn = useAuthState();
  const { favorites } = useFavorites();
  const theme = useThemeMode();

  // 启动时静默尝试恢复会话：HttpOnly Refresh Cookie 换 Access Token
  useEffect(() => {
    tryRestoreSession().finally(() => setSessionReady(true));
  }, []);

  // 移动端菜单抽屉支持 Escape 关闭
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  const navigate = (next: PageKey) => {
    setPage(next);
    setMobileMenuOpen(false);
  };

  // 跳转个股查询并载入该股（支持来源页返回键 & 聚焦区间）
  const openStock = (code: string, focus?: Focus | null, from?: PageKey) => {
    setQueryCode(code);
    setQueryFocus(focus ?? null);
    setQueryFrom(from ?? null);
    setPage("stock");
    setMobileMenuOpen(false);
  };

  const openStockFromMaDuration = (code: string, focus: { start: string; end: string }, pick: number) => {
    setMaDurationPick(pick);
    openStock(code, focus, "maDuration");
  };

  const currentPageMeta = ALL_PAGES.find((p) => p.key === page)!;

  const renderSidebarNav = (onSelect: (k: PageKey) => void) => (
    <nav aria-label="主导航" className="space-y-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.title}>
          <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-muted/80">
            {group.title}
          </div>
          <ul className="space-y-1">
            {group.items.map((item) => {
              const active = page === item.key;
              return (
                <li key={item.key}>
                  <button
                    onClick={() => onSelect(item.key)}
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex min-h-[38px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition active:scale-[0.99] ${
                      active
                        ? "bg-panel text-clay shadow-soft ring-1 ring-line/80"
                        : "text-ink/80 hover:bg-panel/60 hover:text-ink"
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-clay"
                      />
                    )}
                    <span className="flex items-center gap-2.5 truncate">
                      <img
                        src={item.iconSrc}
                        alt=""
                        aria-hidden
                        className={`h-[19px] w-[19px] shrink-0 transition duration-150 ${
                          active
                            ? "opacity-100 scale-[1.04]"
                            : "opacity-85 group-hover:opacity-100 group-hover:scale-[1.04]"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.key === "favorites" && favorites.length > 0 && (
                      <span
                        className={`nums rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          active ? "bg-clay/12 text-clay" : "bg-panel2 text-muted"
                        }`}
                      >
                        {favorites.length}
                      </span>
                    )}
                    {item.key === "paper" && loggedIn && (
                      <span
                        className="h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20"
                        title="已登录模拟盘"
                        aria-label="已登录"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-cream text-ink">
      {/* 桌面端可折叠侧边栏（次级柔和底色 + 1px 细线分隔主画布） */}
      {sidebarOpen && (
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-panel2/70 lg:flex">
          <button
            type="button"
            onClick={() => navigate("overview")}
            className="flex items-center gap-3 border-b border-line/70 px-4 py-4 text-left transition hover:bg-panel/50"
          >
            <img
              src="/brand-logo.svg"
              alt="观澜投研"
              className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-soft ring-1 ring-black/10 dark:ring-white/10"
            />
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold tracking-tight text-ink">
                观澜投研
              </div>
              <div className="truncate text-[11px] text-muted">A股行情与模拟交易台</div>
            </div>
          </button>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3.5">
            {renderSidebarNav(navigate)}
          </div>
          {(rtStatus.data?.trade_date || status.data?.latest_date) && (
            <div className="border-t border-line/70 px-3 py-3">
              <button
                onClick={() => navigate("status")}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs text-muted transition hover:bg-panel/70 hover:text-ink"
              >
                <span className="flex items-center gap-2 truncate">
                  {rtStatus.data?.is_trading && rtStatus.data?.is_realtime_active ? (
                    <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                    </span>
                  ) : (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
                  )}
                  <span className="nums truncate">
                    {rtStatus.data?.is_trading && rtStatus.data?.is_realtime_active
                      ? `实时 ${rtStatus.data.updated_at ?? ""}`
                      : rtStatus.data?.trade_date ?? status.data?.latest_date}
                  </span>
                </span>
                <span className="nums shrink-0 font-medium text-ink/75">
                  {status.data?.n_codes ?? rtStatus.data?.n_quotes} 只
                </span>
              </button>
            </div>
          )}
        </aside>
      )}

      {/* 右侧主工作区 */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* 顶部 Liquid Glass 浮动工具栏 */}
        <header className="glass-bar sticky top-0 z-30 border-b">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              {/* 桌面端：收起/展开侧边栏按钮 */}
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                aria-label={sidebarOpen ? "收起侧边栏" : "展开侧边栏"}
                title={sidebarOpen ? "收起侧边栏" : "展开侧边栏"}
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-panel2 hover:text-ink lg:flex"
              >
                <IconSidebar size={18} />
              </button>
              {/* 移动端：打开全部模块菜单 */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="打开导航菜单"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink transition hover:bg-panel2 lg:hidden"
              >
                <IconMenu size={19} />
              </button>
              <h1 className="truncate text-base font-semibold tracking-tight text-ink sm:text-lg">
                {currentPageMeta.label}
              </h1>
            </div>

            {/* 顶部工具栏全局搜索 + 太阳/月亮外观切换 */}
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-2.5">
              <SearchBox
                compact
                enableShortcut
                placeholder="搜股票代码 / 名称"
                onPick={(code) => openStock(code, null, page === "stock" ? (queryFrom ?? undefined) : page)}
                className="min-w-0 flex-1 max-w-[168px] sm:max-w-xs"
              />
              <div
                role="group"
                aria-label="切换浅色或深色主题"
                className="inline-flex shrink-0 items-center rounded-xl border border-line bg-panel2 p-0.5 shadow-soft"
              >
                <button
                  type="button"
                  onClick={() => setTheme("light")}
                  aria-pressed={theme === "light"}
                  aria-label="浅色主题"
                  title="浅色主题"
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition active:scale-95 ${
                    theme === "light"
                      ? "bg-panel text-clay shadow-soft"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <IconSun size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setTheme("dark")}
                  aria-pressed={theme === "dark"}
                  aria-label="深色主题"
                  title="深色主题"
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition active:scale-95 ${
                    theme === "dark"
                      ? "bg-panel text-clay shadow-soft"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <IconMoon size={15} />
                </button>
              </div>
              {(rtStatus.data?.is_realtime_active || status.data?.latest_date) && (
                <button
                  onClick={() => navigate("status")}
                  className={`hidden shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition xl:inline-flex ${
                    rtStatus.data?.is_trading && rtStatus.data?.is_realtime_active
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "border-line bg-panel text-muted hover:border-clay/50 hover:text-ink"
                  }`}
                  title="查看数据状态与实时行情"
                >
                  {rtStatus.data?.is_trading && rtStatus.data?.is_realtime_active ? (
                    <>
                      <span className="relative flex h-2 w-2" aria-hidden>
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/75" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                      </span>
                      <span className="font-medium">盘中实时</span>
                      <span className="nums">{rtStatus.data.updated_at}</span>
                    </>
                  ) : rtStatus.data?.is_realtime_active ? (
                    <>
                      <span className="font-medium text-ink">今日终盘</span>
                      <span className="nums">{rtStatus.data.trade_date}</span>
                    </>
                  ) : (
                    <>
                      <span className="nums">{status.data?.latest_date}</span>
                      <span>·</span>
                      <span className="nums">{status.data?.n_codes} 只</span>
                    </>
                  )}
                </button>
              )}
              {loggedIn && (
                <button
                  onClick={() => void logout()}
                  className="min-h-[36px] shrink-0 rounded-xl border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted transition hover:border-clay/50 hover:text-ink"
                >
                  退出登录
                </button>
              )}
            </div>
          </div>
        </header>

        {/* 主内容区（开放全幅画布，移动端预留底部 Tab Bar 安全区） */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          <div key={page} className="animate-view-in">
          {page === "overview" && <Overview onOpenStock={(code) => openStock(code, null, "overview")} />}
          {page === "stock" && (
            <StockQuery
              key={`${queryCode ?? "none"}-${queryFocus?.start ?? ""}`}
              initialCode={queryCode}
              focus={queryFocus}
              onPickCode={(code) => {
                setQueryCode(code);
                setQueryFocus(null);
              }}
              onBack={queryFrom && queryFrom !== "stock" ? () => navigate(queryFrom) : undefined}
              backLabel={`返回${ALL_PAGES.find((p) => p.key === queryFrom)?.label ?? ""}`}
            />
          )}
          {page === "favorites" && (
            <Favorites onOpenStock={(code) => openStock(code, null, "favorites")} />
          )}
          {page === "earnings" && (
            <EarningsCalendar onOpenStock={(code) => openStock(code, null, "earnings")} />
          )}
          {page === "rankings" && <Rankings onOpenStock={(code) => openStock(code, null, "rankings")} />}
          {page === "screening" && <Screening onOpenStock={(code) => openStock(code, null, "screening")} />}
          {page === "maDuration" && (
            <MaDuration
              initialPick={maDurationPick}
              onClearPick={() => setMaDurationPick(null)}
              onOpenStock={openStockFromMaDuration}
            />
          )}
          {page === "paper" && !sessionReady && <Loading label="恢复会话…" />}
          {page === "paper" && sessionReady && (loggedIn ? <PaperTrade /> : <Login />)}
          {page === "status" && <Status />}
          </div>
        </main>
      </div>

      {/* 移动端底部 Liquid Glass Tab Bar（5 项核心导航，适配安全区） */}
      <nav
        aria-label="快捷导航"
        className="glass-bar fixed inset-x-0 bottom-0 z-30 border-t lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-5">
          {MOBILE_TABS.map((item) => {
            const active = page === item.key;
            return (
              <button
                key={item.key}
                onClick={() => navigate(item.key)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 text-xs font-medium transition ${
                  active ? "text-clay" : "text-muted hover:text-ink"
                }`}
              >
                <img
                  src={item.iconSrc}
                  alt=""
                  aria-hidden
                  className={`h-5 w-5 transition ${active ? "opacity-100 scale-105" : "opacity-75"}`}
                />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 移动端全模块抽屉（访问 9 个完整分组入口） */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="全部功能导航">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="glass-surface relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r p-4 shadow-lift">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/brand-logo.svg"
                  alt="观澜投研"
                  className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-soft ring-1 ring-black/10 dark:ring-white/10"
                />
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-semibold tracking-tight text-ink">观澜投研</div>
                  <div className="truncate text-[11px] text-muted">A股行情与模拟交易台</div>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="关闭导航菜单"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-panel2 hover:text-ink"
              >
                <IconClose size={18} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {renderSidebarNav(navigate)}
            </div>
            {status.data?.latest_date && (
              <div className="mt-3 border-t border-line pt-3 text-xs text-muted">
                更新至 {status.data.latest_date} · {status.data.n_codes} 只
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
