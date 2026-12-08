"""排行榜接口：涨幅/跌幅/成交额/换手率 Top N。"""
from __future__ import annotations

import pandas as pd
from fastapi import APIRouter, HTTPException, Query

from src import metrics
from src.api import schemas, services
from src.api.util import df_to_records
from src.realtime import store as rt_store

router = APIRouter(tags=["rankings"])

# 允许排序的指标与默认方向（True=升序，用于跌幅榜）
ALLOWED_METRICS = {"pctChg", "amount", "turn"}


@router.get("/rankings", response_model=list[schemas.RankingRow])
def rankings(
    metric: str = Query("pctChg"),
    n: int = Query(50, ge=1, le=200),
    ascending: bool = Query(False),
):
    if metric not in ALLOWED_METRICS:
        raise HTTPException(status_code=400, detail=f"不支持的指标：{metric}")
    df = services.latest_day()
    db_date = None
    if not df.empty and "date" in df.columns:
        db_date = pd.to_datetime(df["date"]).max().strftime("%Y-%m-%d")
    rt_df, _, _ = rt_store.get_snapshot_df(min_date=db_date)
    use_df = rt_df if not rt_df.empty else df

    top = metrics.top_movers(use_df, n=n, metric=metric, ascending=ascending)
    if top.empty:
        return []
    nm = services.name_map()
    top = top.copy()
    if "code_name" in top.columns:
        top["code_name"] = top["code_name"].fillna(top["code"].map(nm))
    else:
        top["code_name"] = top["code"].map(nm)
    cols = ["code", "code_name", "close", "pctChg", "amount", "turn"]
    top = top[[c for c in cols if c in top.columns]]
    return df_to_records(top)
