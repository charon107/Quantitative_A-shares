"""backfill_earnings 区间回补脚本回归测试。"""
import importlib
import os
import sys

import pandas as pd

backfill = importlib.import_module("scripts.backfill_earnings")


def _forecast_df(rows: list[dict]) -> pd.DataFrame:
    cols = [
        "code",
        "end_date",
        "ann_date",
        "type",
        "p_change_min",
        "p_change_max",
        "net_profit_min",
        "net_profit_max",
        "change_reason",
    ]
    return pd.DataFrame(rows, columns=cols)


def test_backfill_captures_standalone_forecasts_without_formal_reports(tmp_path, monkeypatch):
    """区间内无正式财报时，仍应逐日抓取并落盘独立的业绩预告。"""
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "backfill_earnings.py",
            "--outdir",
            str(tmp_path),
            "--start",
            "2026-11-03",
            "--end",
            "2026-11-05",
        ],
    )
    monkeypatch.setattr(backfill.tsc, "configure_rate_limiter", lambda *args: None)
    monkeypatch.setattr(backfill.tsc, "assert_gateway_ok", lambda *a, **kw: None)
    monkeypatch.setattr(backfill.tsc, "fetch_disclosed_report_codes", lambda date, tail_days=0: [])

    seen_dates: list[str] = []

    def _fake_forecast_by_date(date: str) -> pd.DataFrame:
        seen_dates.append(date)
        if date == "2026-11-04":
            return _forecast_df(
                [
                    {
                        "code": "sz.000001",
                        "end_date": "2026-12-31",
                        "ann_date": "2026-11-04",
                        "type": "预增",
                        "p_change_min": 0.2,
                        "p_change_max": 0.3,
                        "net_profit_min": 1e8,
                        "net_profit_max": 1.2e8,
                        "change_reason": "主业增长",
                    }
                ]
            )
        return _forecast_df([])

    monkeypatch.setattr(backfill.tsc, "fetch_forecast_by_date", _fake_forecast_by_date)

    written: dict[str, pd.DataFrame] = {}
    monkeypatch.setattr(
        pd.DataFrame,
        "to_parquet",
        lambda self, path, index=False: written.__setitem__(os.path.basename(path), self.copy()),
    )

    backfill.main()

    assert seen_dates == ["2026-11-03", "2026-11-04", "2026-11-05"]
    assert set(written) == {
        "fundamental.parquet",
        "fundamental_quarterly.parquet",
        "dividend.parquet",
        "forecast.parquet",
        "express.parquet",
    }
    fc = written["forecast.parquet"]
    assert len(fc) == 1
    assert fc.iloc[0]["code"] == "sz.000001"
    assert fc.iloc[0]["ann_date"] == "2026-11-04"


def test_backfill_deduplicates_day_and_per_stock_forecasts(tmp_path, monkeypatch):
    """按日预告与单股预告同时包含同一 (code, end_date, ann_date) 时应去重并保留不同记录。"""
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "backfill_earnings.py",
            "--outdir",
            str(tmp_path),
            "--start",
            "2026-11-03",
            "--end",
            "2026-11-03",
        ],
    )
    monkeypatch.setattr(backfill.tsc, "configure_rate_limiter", lambda *args: None)
    monkeypatch.setattr(backfill.tsc, "assert_gateway_ok", lambda *a, **kw: None)
    monkeypatch.setattr(
        backfill.tsc,
        "fetch_disclosed_report_codes",
        lambda date, tail_days=0: ["sh.600519"],
    )
    monkeypatch.setattr(
        backfill.tsc,
        "fetch_forecast_by_date",
        lambda date: _forecast_df(
            [
                {
                    "code": "sh.600519",
                    "end_date": "2026-12-31",
                    "ann_date": "2026-11-03",
                    "type": "预增",
                    "p_change_min": 0.1,
                    "p_change_max": 0.2,
                    "net_profit_min": 1e9,
                    "net_profit_max": 1.1e9,
                    "change_reason": "day",
                },
                {
                    "code": "sz.000858",
                    "end_date": "2026-12-31",
                    "ann_date": "2026-11-03",
                    "type": "略增",
                    "p_change_min": 0.05,
                    "p_change_max": 0.1,
                    "net_profit_min": 5e8,
                    "net_profit_max": 6e8,
                    "change_reason": "standalone",
                },
            ]
        ),
    )

    def _fake_fetch_one(code: str) -> dict[str, pd.DataFrame]:
        return {
            "annual": pd.DataFrame(),
            "quarterly": pd.DataFrame(),
            "dividend": pd.DataFrame(),
            "forecast": _forecast_df(
                [
                    {
                        "code": code,
                        "end_date": "2026-12-31",
                        "ann_date": "2026-11-03",
                        "type": "预增",
                        "p_change_min": 0.1,
                        "p_change_max": 0.2,
                        "net_profit_min": 1e9,
                        "net_profit_max": 1.1e9,
                        "change_reason": "per_stock",
                    }
                ]
            ),
            "express": pd.DataFrame(),
        }

    monkeypatch.setattr(backfill, "_fetch_one", _fake_fetch_one)

    written: dict[str, pd.DataFrame] = {}
    monkeypatch.setattr(
        pd.DataFrame,
        "to_parquet",
        lambda self, path, index=False: written.__setitem__(os.path.basename(path), self.copy()),
    )

    backfill.main()

    fc = written["forecast.parquet"]
    assert len(fc) == 2
    by_code = dict(zip(fc["code"], fc["change_reason"]))
    assert by_code == {"sh.600519": "per_stock", "sz.000858": "standalone"}
