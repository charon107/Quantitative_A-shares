"""盘中实时行情后台采集器（挂在 FastAPI lifespan 中）。

- 仅在交易时段（09:15–11:35 / 12:55–15:05 CST）每 15 秒抓取一次全市场主板实时快照；
- 若在工作日 15:05–18:00 启动且 DuckDB 尚未入库当日收盘，启动时自动抓一次终盘快照填补空窗；
- 非交易时段完全静默零外部请求；连续失败 3 次自动退避 60 秒。
"""
from __future__ import annotations

import asyncio
import logging
import os

from src import metrics
from src.realtime import provider, store

logger = logging.getLogger(__name__)

_POLL_INTERVAL = float(os.environ.get("REALTIME_POLL_SECONDS", "15"))
_IDLE_SLEEP = 60.0
_BACKOFF_SLEEP = 60.0


def _all_mainboard_codes() -> list[str]:
    try:
        nm = metrics.name_map()
        if nm:
            return list(nm.keys())
    except Exception as exc:
        logger.warning("realtime: failed to load stock codes: %s", exc)
    return []


def _db_latest_date() -> str | None:
    try:
        st = metrics.data_status()
        return st.get("latest_date")
    except Exception:
        return None


def refresh_once() -> int:
    """同步抓取一次全市场快照并写入 Redis/内存；返回有效条数。"""
    codes = _all_mainboard_codes()
    if not codes:
        return 0
    quotes = provider.fetch_tencent_quotes(codes)
    if not quotes:
        return 0
    # 取多数票一致的最新交易日（避免停牌股旧日期干扰）
    dates = [q["date"] for q in quotes.values() if q.get("date")]
    if not dates:
        return 0
    trade_date = max(set(dates), key=dates.count)
    # 过滤掉停牌且停在旧交易日的脏日期，统一标注本次快照日期与时间
    updated_at = store.now_cst().strftime("%H:%M:%S")
    clean = {c: q for c, q in quotes.items() if q.get("date") == trade_date}
    if not clean:
        return 0
    store.save_snapshot(clean, trade_date=trade_date, updated_at=updated_at)
    return len(clean)


async def run_poller(stop_event: asyncio.Event) -> None:
    """后台异步循环，收到 stop_event 立即退出。"""
    if os.environ.get("REALTIME_ENABLED", "1").strip().lower() in ("0", "false", "no"):
        logger.info("realtime poller disabled by REALTIME_ENABLED")
        return

    logger.info("realtime poller started (interval=%ss)", _POLL_INTERVAL)
    failures = 0
    did_post_close_date: str | None = None

    while not stop_event.is_set():
        try:
            now = store.now_cst()
            today_str = now.strftime("%Y-%m-%d")
            in_trading = store.is_trading_hours(now)
            need_post_close = (
                store.is_post_close_window(now)
                and did_post_close_date != today_str
                and ((_db_latest_date() or "") < today_str)
            )

            if in_trading or need_post_close:
                count = await asyncio.to_thread(refresh_once)
                if count > 0:
                    failures = 0
                    if need_post_close and not in_trading:
                        did_post_close_date = today_str
                    logger.debug("realtime snapshot refreshed: %d stocks", count)
                else:
                    failures += 1
                    logger.warning("realtime refresh returned 0 stocks (failures=%d)", failures)

                wait_s = _BACKOFF_SLEEP if failures >= 3 else _POLL_INTERVAL
            else:
                failures = 0
                wait_s = _IDLE_SLEEP
        except asyncio.CancelledError:
            break
        except Exception as exc:
            failures += 1
            logger.warning("realtime poller error (failures=%d): %s", failures, exc)
            wait_s = _BACKOFF_SLEEP if failures >= 3 else _POLL_INTERVAL

        try:
            await asyncio.wait_for(stop_event.wait(), timeout=wait_s)
        except asyncio.TimeoutError:
            pass

    logger.info("realtime poller stopped")
