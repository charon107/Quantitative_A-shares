"""盘中实时行情模块单测（解析口径、交易时段判定、冷热层切换）。"""
from datetime import datetime

from src.realtime import provider, store


def test_to_tx_code():
    assert provider.to_tx_code("sh.600519") == "sh600519"
    assert provider.to_tx_code("sz.000001") == "sz000001"
    assert provider.to_tx_code("SH600000") == "sh600000"
    assert provider.to_tx_code("bj.430047") is None
    assert provider.to_tx_code("invalid") is None


def test_parse_tx_line_units():
    # 构造 40 段腾讯行情行，核对单位：volume=手，amount=万元*10(千元)
    parts = ["0"] * 45
    parts[0] = 'v_sh600519="1'
    parts[1] = "贵州茅台"
    parts[2] = "600519"
    parts[3] = "1511.01"   # close
    parts[4] = "1532.88"   # pre_close
    parts[5] = "1535.00"   # open
    parts[6] = "32218"     # volume (手)
    parts[30] = "20261208142800"
    parts[32] = "-1.43"    # pctChg (%)
    parts[33] = "1535.00"  # high
    parts[34] = "1508.00"  # low
    parts[37] = "489069"   # amount (万元)
    parts[38] = "0.26"     # turn (%)
    line = "~".join(parts) + '";'

    rec = provider._parse_tx_line(line)
    assert rec is not None
    assert rec["code"] == "sh.600519"
    assert rec["code_name"] == "贵州茅台"
    assert rec["date"] == "2026-12-08"
    assert rec["quote_time"] == "14:28:00"
    assert rec["close"] == 1511.01
    assert rec["volume"] == 32218.0
    assert rec["amount"] == 4890690.0  # 千元
    assert rec["pctChg"] == -1.43
    assert rec["turn"] == 0.26


def test_is_trading_hours():
    assert store.is_trading_hours(datetime(2026, 12, 8, 9, 30, tzinfo=store.CST)) is True
    assert store.is_trading_hours(datetime(2026, 12, 8, 12, 0, tzinfo=store.CST)) is False
    assert store.is_trading_hours(datetime(2026, 12, 8, 14, 30, tzinfo=store.CST)) is True
    assert store.is_trading_hours(datetime(2026, 12, 8, 15, 30, tzinfo=store.CST)) is False
    assert store.is_trading_hours(datetime(2026, 12, 6, 10, 0, tzinfo=store.CST)) is False  # 周日


def test_snapshot_handoff():
    sample = {
        "sh.600519": {
            "code": "sh.600519",
            "code_name": "贵州茅台",
            "date": "2026-12-08",
            "quote_time": "14:30:00",
            "open": 1535.0,
            "high": 1535.0,
            "low": 1508.0,
            "close": 1511.0,
            "pre_close": 1532.88,
            "volume": 32000.0,
            "amount": 4890000.0,
            "pctChg": -1.43,
            "turn": 0.26,
        }
    }
    store.save_snapshot(sample, trade_date="2026-12-08", updated_at="14:30:00")
    # DuckDB 滞后一日 -> 返回实时快照
    df, dt, tm = store.get_snapshot_df(min_date="2026-12-07")
    assert len(df) == 1 and dt == "2026-12-08" and tm == "14:30:00"
    # DuckDB 已入库当日 -> 自动切回 DuckDB（返回空表）
    df2, dt2, _ = store.get_snapshot_df(min_date="2026-12-08")
    assert df2.empty and dt2 is None
