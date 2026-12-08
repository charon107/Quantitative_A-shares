"""实时行情状态与按需报价接口（盘中热层）。"""
from __future__ import annotations

from fastapi import APIRouter, Query

from src import metrics
from src.api import schemas
from src.realtime import store as rt_store

router = APIRouter(prefix="/realtime", tags=["realtime"])


@router.get("/status", response_model=schemas.RealtimeStatus)
def realtime_status():
    """返回当前实时行情热层状态（是否盘中、实时日期、更新时间、覆盖只数）。"""
    try:
        db_date = metrics.data_status().get("latest_date")
    except Exception:
        db_date = None
    return schemas.RealtimeStatus(**rt_store.get_realtime_status(db_latest_date=db_date))


@router.get("/quotes", response_model=list[schemas.QuoteRow])
def realtime_quotes(codes: str = Query(..., min_length=1)):
    """按需拉取指定股票的最新实时报价（上限 200 只）。"""
    code_list = list(dict.fromkeys(c.strip() for c in codes.split(",") if c.strip()))[:200]
    got = rt_store.get_quotes(code_list, allow_live_fetch=True)
    return [
        schemas.QuoteRow(
            code=c,
            code_name=rec.get("code_name"),
            date=rec.get("date"),
            close=rec.get("close"),
            pctChg=rec.get("pctChg"),
            is_realtime=True,
            quote_time=rec.get("quote_time"),
        )
        for c in code_list
        if (rec := got.get(c)) is not None
    ]
