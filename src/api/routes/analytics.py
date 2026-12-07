"""分析接口：MA5>MA20 多头时长分布、数据状态。"""
from __future__ import annotations

from fastapi import APIRouter, Query

from src import cache, metrics
from src.api import schemas, services

router = APIRouter(tags=["analytics"])


@router.get("/ma-duration", response_model=schemas.MaDuration)
def ma_duration():
    df = services.ma_duration()
    if df.empty:
        summary = schemas.DurationSummary(total=0, ongoing=0, closed=0, median=None, p90=None, max=None)
        return schemas.MaDuration(summary=summary, buckets=[])

    durations = df["duration"]
    n_total = len(df)
    n_ongoing = int(df["ongoing"].sum())
    max_d = int(durations.max())
    summary = schemas.DurationSummary(
        total=n_total,
        ongoing=n_ongoing,
        closed=n_total - n_ongoing,
        median=float(durations.median()),
        p90=float(durations.quantile(0.90)),
        max=max_d,
    )
    # 向量化按持续天数分桶（首屏仅传 ~120 个桶而非 4.6 万条原始明细，体积从 5.6MB 降至 ~3KB）
    grouped = df.groupby(["duration", "ongoing"]).size().unstack(fill_value=0)
    closed_col = grouped[False] if False in grouped.columns else None
    ongoing_col = grouped[True] if True in grouped.columns else None
    buckets = [
        schemas.DurationBucket(
            duration=d,
            closed=int(closed_col.get(d, 0)) if closed_col is not None else 0,
            ongoing=int(ongoing_col.get(d, 0)) if ongoing_col is not None else 0,
        )
        for d in range(1, max_d + 1)
    ]
    return schemas.MaDuration(summary=summary, buckets=buckets)


@router.get("/ma-duration/samples", response_model=list[schemas.DurationSample])
def ma_duration_samples(duration: int = Query(..., ge=1, description="持续交易日数")):
    df = services.ma_duration()
    if df.empty:
        return []
    sub = df[df["duration"] == duration]
    if sub.empty:
        return []
    sub = sub.sort_values(by=["ongoing", "start_date"], ascending=[False, False])
    nm = services.name_map()
    return [
        schemas.DurationSample(
            code=r["code"],
            code_name=nm.get(r["code"]),
            start_date=str(r["start_date"]),
            end_date=str(r["end_date"]),
            duration=int(r["duration"]),
            ongoing=bool(r["ongoing"]),
        )
        for r in sub.to_dict("records")
    ]


@router.get("/status", response_model=schemas.Status)
def status():
    st = metrics.data_status()
    return schemas.Status(
        latest_date=st["latest_date"],
        n_codes=st["n_codes"],
        n_rows=st["n_rows"],
        redis_available=cache.is_available(),
        # 统计起始按库内实际最早 K 线日期；空库时回退到配置常量
        start_date=st.get("earliest_date") or services.DEFAULT_START,
    )
