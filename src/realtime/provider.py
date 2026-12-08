"""实时行情数据源：腾讯财经批量快照接口（qt.gtimg.cn）。

字段单位严格对齐 DuckDB `kline` 表口径：
- open / high / low / close / pre_close: 元
- volume: 手（与 Tushare vol 一致）
- amount: 千元（腾讯返回万元，乘 10 对齐 Tushare amount 千元口径）
- pctChg: 涨跌幅百分比（如 -1.43）
- turn: 换手率百分比（如 0.26）
"""
from __future__ import annotations

import logging
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

logger = logging.getLogger(__name__)

_TX_URL = "http://qt.gtimg.cn/q={codes}"
_HEADERS = {"User-Agent": "Mozilla/5.0"}
_BATCH_SIZE = 80
_TIMEOUT = 5.0


def to_tx_code(code: str) -> str | None:
    """'sh.600519' -> 'sh600519'；不合法返回 None。"""
    c = code.strip().lower()
    if "." in c:
        mkt, num = c.split(".", 1)
        if mkt in ("sh", "sz") and len(num) == 6 and num.isdigit():
            return f"{mkt}{num}"
    elif len(c) == 8 and c[:2] in ("sh", "sz") and c[2:].isdigit():
        return c
    return None


def _to_float(val: str) -> float | None:
    try:
        v = float(val)
        return v
    except (TypeError, ValueError):
        return None


def _parse_tx_line(line: str) -> dict | None:
    """解析单行腾讯行情文本。"""
    if "=\"" not in line:
        return None
    prefix, rest = line.split("=\"", 1)
    tx_code = prefix.replace("v_", "").strip().lower()
    if len(tx_code) != 8 or tx_code[:2] not in ("sh", "sz"):
        return None
    code = f"{tx_code[:2]}.{tx_code[2:]}"

    parts = rest.rstrip("\";\r\n").split("~")
    if len(parts) < 39:
        return None

    name = parts[1].strip() or None
    close = _to_float(parts[3])
    pre_close = _to_float(parts[4])
    open_p = _to_float(parts[5])
    vol = _to_float(parts[6])
    ts_raw = parts[30].strip()  # YYYYMMDDHHMMSS
    pct = _to_float(parts[32])
    high = _to_float(parts[33])
    low = _to_float(parts[34])
    amt_wan = _to_float(parts[37])
    turn = _to_float(parts[38])

    # 停牌或未开盘时 close/open 可能为 0：有效价回退昨收，但保留成交量 0
    if close is None or close <= 0:
        if pre_close is not None and pre_close > 0:
            close = pre_close
        else:
            return None
    if open_p is None or open_p <= 0:
        open_p = close
    if high is None or high <= 0:
        high = max(open_p, close)
    if low is None or low <= 0:
        low = min(open_p, close)

    if len(ts_raw) >= 14 and ts_raw[:8].isdigit():
        trade_date = f"{ts_raw[0:4]}-{ts_raw[4:6]}-{ts_raw[6:8]}"
        quote_time = f"{ts_raw[8:10]}:{ts_raw[10:12]}:{ts_raw[12:14]}"
    else:
        return None

    return {
        "code": code,
        "code_name": name,
        "date": trade_date,
        "quote_time": quote_time,
        "open": open_p,
        "high": high,
        "low": low,
        "close": close,
        "pre_close": pre_close,
        "volume": vol if vol is not None else 0.0,
        # 腾讯成交额为万元 -> 乘 10 对齐 DuckDB/Tushare 的千元口径
        "amount": (amt_wan * 10.0) if amt_wan is not None else 0.0,
        "pctChg": pct if pct is not None else 0.0,
        "turn": turn if turn is not None else 0.0,
    }


def _fetch_batch(tx_codes: list[str]) -> dict[str, dict]:
    if not tx_codes:
        return {}
    url = _TX_URL.format(codes=",".join(tx_codes))
    req = urllib.request.Request(url, headers=_HEADERS)
    with urllib.request.urlopen(req, timeout=_TIMEOUT) as resp:
        raw = resp.read().decode("gbk", errors="replace")
    out: dict[str, dict] = {}
    for line in raw.splitlines():
        rec = _parse_tx_line(line)
        if rec is not None:
            out[rec["code"]] = rec
    return out


def fetch_tencent_quotes(codes: list[str], max_workers: int = 8) -> dict[str, dict]:
    """批量拉取实时行情快照；返回 {code: quote_dict}。"""
    tx_list = list(dict.fromkeys(tx for c in codes if (tx := to_tx_code(c)) is not None))
    if not tx_list:
        return {}
    batches = [tx_list[i : i + _BATCH_SIZE] for i in range(0, len(tx_list), _BATCH_SIZE)]
    if len(batches) == 1:
        try:
            return _fetch_batch(batches[0])
        except Exception as exc:
            logger.warning("tencent single batch failed: %s", exc)
            return {}

    merged: dict[str, dict] = {}
    with ThreadPoolExecutor(max_workers=min(max_workers, len(batches))) as pool:
        futs = [pool.submit(_fetch_batch, b) for b in batches]
        for fut in as_completed(futs):
            try:
                merged.update(fut.result())
            except Exception as exc:
                logger.warning("tencent batch failed: %s", exc)
    return merged
