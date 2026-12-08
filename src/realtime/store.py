"""盘中实时行情存储层（Redis 热缓存 + 进程内微缓存降级）。

职责：
1. 交易时段判断（Asia/Shanghai 09:15–11:35 / 12:55–15:05，周一至周五）。
2. 全市场实时快照读写（Redis key: rt:snapshot，TTL 12 小时，覆盖盘中至 17:17 Tushare 入库窗口）。
3. 单股/自选股按需热拉取（盘中若缓存超过 5 秒，直连腾讯 ~100ms 刷新并回写内存微缓存）。
"""
from __future__ import annotations

import json
import threading
import time
from datetime import datetime, time as dtime, timezone, timedelta

import pandas as pd

from src import cache
from src.realtime.provider import fetch_tencent_quotes

CST = timezone(timedelta(hours=8))

_REDIS_KEY = "rt:snapshot:v1"
_REDIS_TTL = 43200  # 12 小时：收盘后保持当日终盘价直到 17:17 DuckDB 落盘
_SINGLE_FRESH_SEC = 5.0
_MEM_CACHE_TTL = 2.0

_lock = threading.Lock()
_mem_snapshot: dict[str, dict] = {}
_mem_trade_date: str | None = None
_mem_updated_at: str | None = None
_mem_loaded_ts: float = 0.0
_single_cache: dict[str, tuple[float, dict]] = {}


def now_cst() -> datetime:
    return datetime.now(CST)


def is_trading_hours(dt: datetime | None = None) -> bool:
    """判断当前是否处于 A 股交易时段（含集合竞价前 15 分钟与收盘后 5 分钟缓冲）。"""
    t = dt or now_cst()
    if t.weekday() >= 5:
        return False
    hm = t.time()
    return (dtime(9, 15) <= hm <= dtime(11, 35)) or (dtime(12, 55) <= hm <= dtime(15, 5))


def is_post_close_window(dt: datetime | None = None) -> bool:
    """工作日收盘后至盘后入库前的窗口（15:05–18:00），启动时可补抓一次终盘快照。"""
    t = dt or now_cst()
    if t.weekday() >= 5:
        return False
    hm = t.time()
    return dtime(15, 5) < hm <= dtime(18, 0)


def save_snapshot(quotes: dict[str, dict], trade_date: str, updated_at: str) -> None:
    """保存全市场实时快照到内存与 Redis。"""
    global _mem_snapshot, _mem_trade_date, _mem_updated_at, _mem_loaded_ts
    now_ts = time.time()
    with _lock:
        _mem_snapshot = quotes
        _mem_trade_date = trade_date
        _mem_updated_at = updated_at
        _mem_loaded_ts = now_ts

    client = cache._get_redis()
    if client is not None:
        try:
            payload = json.dumps(
                {"trade_date": trade_date, "updated_at": updated_at, "quotes": quotes},
                ensure_ascii=False,
                separators=(",", ":"),
            )
            client.set(_REDIS_KEY, payload, ex=_REDIS_TTL)
        except Exception:
            pass


def _load_snapshot() -> tuple[dict[str, dict], str | None, str | None]:
    global _mem_snapshot, _mem_trade_date, _mem_updated_at, _mem_loaded_ts
    now_ts = time.time()
    with _lock:
        if _mem_snapshot and (now_ts - _mem_loaded_ts) < _MEM_CACHE_TTL:
            return _mem_snapshot, _mem_trade_date, _mem_updated_at

    client = cache._get_redis()
    if client is not None:
        try:
            raw = client.get(_REDIS_KEY)
            if raw:
                obj = json.loads(raw)
                quotes = obj.get("quotes") or {}
                tdate = obj.get("trade_date")
                uat = obj.get("updated_at")
                with _lock:
                    _mem_snapshot = quotes
                    _mem_trade_date = tdate
                    _mem_updated_at = uat
                    _mem_loaded_ts = now_ts
                return quotes, tdate, uat
        except Exception:
            pass

    with _lock:
        return _mem_snapshot, _mem_trade_date, _mem_updated_at


def get_snapshot_df(min_date: str | None = None) -> tuple[pd.DataFrame, str | None, str | None]:
    """返回全市场实时快照 DataFrame（列结构对齐 metrics.load_all_latest_day）。

    若 min_date 给定（通常为 DuckDB latest_date）且实时快照日期 <= min_date，返回空表，
    确保盘后 DuckDB 入库完成后无缝切回前复权正式日线。
    """
    quotes, trade_date, updated_at = _load_snapshot()
    if not quotes or not trade_date:
        return pd.DataFrame(), None, None
    if min_date and trade_date <= min_date:
        return pd.DataFrame(), None, None

    df = pd.DataFrame(quotes.values())
    if df.empty:
        return df, None, None
    return df, trade_date, updated_at


def get_quote(code: str, min_date: str | None = None, allow_live_fetch: bool = True) -> dict | None:
    """获取单只股票最新实时行情；盘中超过 5 秒时按需直连腾讯刷新。"""
    now_ts = time.time()
    if allow_live_fetch and is_trading_hours():
        with _lock:
            hit = _single_cache.get(code)
            if hit and (now_ts - hit[0]) < _SINGLE_FRESH_SEC:
                rec = hit[1]
                if not min_date or rec["date"] > min_date:
                    return rec
        fresh = fetch_tencent_quotes([code])
        rec = fresh.get(code)
        if rec is not None:
            with _lock:
                _single_cache[code] = (now_ts, rec)
            if not min_date or rec["date"] > min_date:
                return rec

    quotes, trade_date, _ = _load_snapshot()
    if not quotes or not trade_date:
        return None
    if min_date and trade_date <= min_date:
        return None
    return quotes.get(code)


def get_quotes(codes: list[str], min_date: str | None = None, allow_live_fetch: bool = True) -> dict[str, dict]:
    """批量获取实时行情（用于自选股/多股报价）。"""
    if not codes:
        return {}
    now_ts = time.time()
    out: dict[str, dict] = {}
    stale: list[str] = []

    if allow_live_fetch and is_trading_hours():
        with _lock:
            for c in codes:
                hit = _single_cache.get(c)
                if hit and (now_ts - hit[0]) < _SINGLE_FRESH_SEC:
                    if not min_date or hit[1]["date"] > min_date:
                        out[c] = hit[1]
                else:
                    stale.append(c)
        if stale:
            fresh = fetch_tencent_quotes(stale)
            with _lock:
                for c, rec in fresh.items():
                    _single_cache[c] = (now_ts, rec)
                    if not min_date or rec["date"] > min_date:
                        out[c] = rec
        return out

    quotes, trade_date, _ = _load_snapshot()
    if not quotes or not trade_date or (min_date and trade_date <= min_date):
        return {}
    return {c: quotes[c] for c in codes if c in quotes}


def get_realtime_status(db_latest_date: str | None = None) -> dict:
    """返回实时行情层运行状态，供顶部徽标与数据状态页展示。"""
    quotes, trade_date, updated_at = _load_snapshot()
    trading = is_trading_hours()
    active = bool(quotes and trade_date and (not db_latest_date or trade_date > db_latest_date))
    return {
        "is_trading": trading,
        "is_realtime_active": active,
        "trade_date": trade_date if active else db_latest_date,
        "updated_at": updated_at if active else None,
        "n_quotes": len(quotes) if active else 0,
        "source": "tencent" if active else "duckdb",
    }
