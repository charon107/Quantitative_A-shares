"""个股相关接口：搜索、K线（含均线）、滚动波动率。"""
from __future__ import annotations

import pandas as pd
from fastapi import APIRouter, HTTPException, Query

from src import metrics
from src.api import schemas, services
from src.api.util import df_to_records
from src.realtime import store as rt_store

router = APIRouter(prefix="/stocks", tags=["stocks"])


@router.get("/search", response_model=list[schemas.SearchRow])
def search(q: str = Query(..., min_length=1), limit: int = Query(50, ge=1, le=200)):
    return df_to_records(metrics.search_stocks(q, limit))


@router.get("/quotes", response_model=list[schemas.QuoteRow])
def quotes(codes: str = Query(..., min_length=1)):
    """批量最新行情快照（盘中自动叠加腾讯实时价）。codes 去重后上限 200 只；未命中的不返回。"""
    code_list = list(dict.fromkeys(c.strip() for c in codes.split(",") if c.strip()))[:200]
    rows = df_to_records(metrics.latest_quotes(code_list))
    if not rows:
        return []
    db_dates = [r["date"] for r in rows if r.get("date")]
    min_date = max(db_dates) if db_dates else None
    rt_map = rt_store.get_quotes(code_list, min_date=min_date, allow_live_fetch=True)
    if rt_map:
        for r in rows:
            rt = rt_map.get(r["code"])
            if rt and (not r.get("date") or rt["date"] > r["date"]):
                r["date"] = rt["date"]
                r["close"] = rt["close"]
                r["pctChg"] = rt["pctChg"]
                r["is_realtime"] = True
                r["quote_time"] = rt.get("quote_time")
    return rows


@router.get("/{code}/kline", response_model=schemas.StockKline)
def kline(code: str):
    try:
        df = metrics.load_stock_kline(code)
    except LookupError:
        raise HTTPException(status_code=404, detail=f"无数据：{code}")

    is_realtime = False
    quote_time = None
    last_db_date = (
        pd.to_datetime(df["date"]).max().strftime("%Y-%m-%d")
        if not df.empty and "date" in df.columns
        else None
    )
    rt_q = rt_store.get_quote(code, min_date=last_db_date, allow_live_fetch=True)
    if rt_q and (not last_db_date or rt_q["date"] > last_db_date):
        live_row = pd.DataFrame(
            [
                {
                    "date": pd.to_datetime(rt_q["date"]),
                    "open": rt_q["open"],
                    "high": rt_q["high"],
                    "low": rt_q["low"],
                    "close": rt_q["close"],
                    "volume": rt_q["volume"],
                    "amount": rt_q["amount"],
                    "pctChg": rt_q["pctChg"],
                    "turn": rt_q["turn"],
                }
            ]
        )
        df = pd.concat([df, live_row], ignore_index=True)
        is_realtime = True
        quote_time = rt_q.get("quote_time")

    df = metrics.add_moving_averages(df)
    nm = services.name_map()
    return schemas.StockKline(
        code=code,
        code_name=nm.get(code),
        points=df_to_records(df),
        pub_dates=metrics.announcement_dates(code),
        is_realtime=is_realtime,
        quote_time=quote_time,
    )


@router.get("/{code}/volatility", response_model=list[schemas.VolatilityPoint])
def volatility(code: str, window: int = Query(20, ge=2, le=250)):
    try:
        frame = metrics.volatility_frame(code, window)
    except LookupError:
        raise HTTPException(status_code=404, detail=f"无数据：{code}")
    return df_to_records(frame)


@router.get("/{code}/info", response_model=schemas.CompanyInfo)
def company_info(code: str):
    df = metrics.company_info_df(code)
    if df.empty:
        raise HTTPException(status_code=404, detail=f"无公司信息：{code}")
    rec = df_to_records(df, date_cols=())[0]
    return schemas.CompanyInfo(**rec)


# 以下财务扩展接口无数据时返回 200 + 空列表（前端整卡静默隐藏，避免 404 噪音）。
# 直连 DuckDB 不走 Redis（单 code 主键查询毫秒级，客户端 react-query 缓存即可）。
@router.get("/{code}/fundamental/quarterly", response_model=schemas.QuarterlyFundamental)
def fundamental_quarterly(code: str):
    df = metrics.quarterly_fundamental(code)
    nm = services.name_map()
    return schemas.QuarterlyFundamental(
        code=code, code_name=nm.get(code), points=df_to_records(df, date_cols=())
    )


@router.get("/{code}/valuation", response_model=schemas.Valuation)
def valuation(code: str):
    df = metrics.valuation_daily(code)
    nm = services.name_map()
    return schemas.Valuation(
        code=code, code_name=nm.get(code), points=df_to_records(df, date_cols=("date",))
    )


@router.get("/{code}/dividend", response_model=list[schemas.DividendRow])
def dividend(code: str):
    return df_to_records(metrics.dividend_history(code), date_cols=())


@router.get("/{code}/earnings", response_model=schemas.EarningsNews)
def earnings(code: str):
    nm = services.name_map()
    return schemas.EarningsNews(
        code=code,
        code_name=nm.get(code),
        forecasts=df_to_records(metrics.forecast_history(code), date_cols=()),
        express=df_to_records(metrics.express_history(code), date_cols=()),
    )
