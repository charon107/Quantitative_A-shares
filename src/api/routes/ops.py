"""运维监控接口（仅 admin 管理员角色可访问）。

采集服务器磁盘存储余量、数据库文件体积、DuckDB 各表行数、主机内存/CPU 负载、
Redis 内存与键数、盘中实时热层状态以及数据新鲜度。
"""
from __future__ import annotations

import os
import shutil
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, Depends

from src import cache, db, metrics
from src.auth.dependencies import require_tenant_admin
from src.auth.models import Principal
from src.realtime import store as rt_store

router = APIRouter(prefix="/ops", tags=["ops"])

_CST = timezone(timedelta(hours=8))
_PROCESS_START = time.time()
_ROOT = Path(__file__).resolve().parents[3]

_TRACKED_TABLES = (
    ("kline", "日线行情 (kline)"),
    ("stock_meta", "股票元数据 (stock_meta)"),
    ("stock_fundamental", "年度基本面 (stock_fundamental)"),
    ("stock_fundamental_quarterly", "季度基本面 (stock_fundamental_quarterly)"),
    ("stock_forecast", "业绩预告 (stock_forecast)"),
    ("stock_express", "业绩快报 (stock_express)"),
    ("stock_dividend", "分红送股 (stock_dividend)"),
    ("selected_stocks", "基本面选股池 (selected_stocks)"),
)


def _fmt_mtime(path: Path) -> str | None:
    try:
        ts = path.stat().st_mtime
        return datetime.fromtimestamp(ts, tz=_CST).strftime("%Y-%m-%d %H:%M:%S")
    except OSError:
        return None


def _dir_size_bytes(path: Path) -> int:
    total = 0
    if not path.exists():
        return 0
    for root, _dirs, files in os.walk(path):
        for f in files:
            try:
                total += (Path(root) / f).stat().st_size
            except OSError:
                pass
    return total


def _disk_stats() -> dict:
    target = Path(db.DUCKDB_PATH).resolve().parent
    if not target.exists():
        target = _ROOT
    usage = shutil.disk_usage(str(target))
    total_gb = usage.total / (1024 ** 3)
    used_gb = usage.used / (1024 ** 3)
    free_gb = usage.free / (1024 ** 3)
    used_pct = (usage.used / usage.total * 100.0) if usage.total > 0 else 0.0
    return {
        "mount": "/" if os.name != "nt" else str(target.drive or target),
        "total_gb": round(total_gb, 2),
        "used_gb": round(used_gb, 2),
        "free_gb": round(free_gb, 2),
        "used_pct": round(used_pct, 1),
    }


def _memory_stats() -> dict:
    meminfo = Path("/proc/meminfo")
    if not meminfo.exists():
        return {"total_mb": None, "used_mb": None, "available_mb": None, "used_pct": None}
    vals: dict[str, int] = {}
    try:
        for line in meminfo.read_text(encoding="utf-8").splitlines():
            if ":" not in line:
                continue
            k, v = line.split(":", 1)
            parts = v.strip().split()
            if parts and parts[0].isdigit():
                vals[k] = int(parts[0])  # kB
        total_kb = vals.get("MemTotal", 0)
        avail_kb = vals.get("MemAvailable", vals.get("MemFree", 0))
        used_kb = max(0, total_kb - avail_kb)
        return {
            "total_mb": round(total_kb / 1024.0, 1),
            "used_mb": round(used_kb / 1024.0, 1),
            "available_mb": round(avail_kb / 1024.0, 1),
            "used_pct": round((used_kb / total_kb * 100.0), 1) if total_kb > 0 else 0.0,
        }
    except OSError:
        return {"total_mb": None, "used_mb": None, "available_mb": None, "used_pct": None}


def _cpu_stats() -> dict:
    load_1m = load_5m = load_15m = None
    if hasattr(os, "getloadavg"):
        try:
            l1, l5, l15 = os.getloadavg()
            load_1m, load_5m, load_15m = round(l1, 2), round(l5, 2), round(l15, 2)
        except OSError:
            pass
    uptime_sec = None
    uptime_file = Path("/proc/uptime")
    if uptime_file.exists():
        try:
            uptime_sec = int(float(uptime_file.read_text(encoding="utf-8").split()[0]))
        except Exception:
            pass
    return {
        "cores": os.cpu_count() or 1,
        "load_1m": load_1m,
        "load_5m": load_5m,
        "load_15m": load_15m,
        "uptime_sec": uptime_sec,
        "process_uptime_sec": int(time.time() - _PROCESS_START),
    }


def _storage_files() -> list[dict]:
    db_path = Path(db.DUCKDB_PATH)
    paper_path = Path(os.environ.get("PAPER_DUCKDB_PATH", str(_ROOT / "paper.duckdb")))
    logs_dir = _ROOT / "logs"
    ingest_state = Path(os.environ.get("INGEST_STATE_PATH", str(_ROOT / "ingest_state.json")))

    items: list[dict] = []
    for name, p, is_dir in (
        ("主行情库 (market.duckdb)", db_path, False),
        ("模拟盘库 (paper.duckdb)", paper_path, False),
        ("审计与运行日志 (logs/)", logs_dir, True),
        ("入库状态记录 (ingest_state.json)", ingest_state, False),
    ):
        if is_dir:
            sz = _dir_size_bytes(p)
        else:
            sz = p.stat().st_size if p.exists() else 0
        items.append(
            {
                "name": name,
                "exists": p.exists(),
                "size_mb": round(sz / (1024 * 1024), 2),
                "updated_at": _fmt_mtime(p),
            }
        )
    return items


def _duckdb_tables_and_freshness() -> tuple[list[dict], str | None]:
    tables: list[dict] = []
    earnings_latest: str | None = None
    try:
        with db.connect(read_only=True) as conn:
            existing = {
                r[0]
                for r in conn.execute(
                    "SELECT table_name FROM information_schema.tables WHERE table_schema='main'"
                ).fetchall()
            }
            for tname, label in _TRACKED_TABLES:
                if tname not in existing:
                    tables.append({"table": tname, "label": label, "rows": 0})
                    continue
                cnt = int(conn.execute(f"SELECT COUNT(*) FROM {tname}").fetchone()[0])
                tables.append({"table": tname, "label": label, "rows": cnt})

            cand_dates: list[str] = []
            for tname in ("stock_fundamental_quarterly", "stock_forecast", "stock_express"):
                if tname in existing:
                    row = conn.execute(f"SELECT MAX(ann_date) FROM {tname}").fetchone()
                    if row and row[0]:
                        cand_dates.append(str(row[0])[:10])
            if cand_dates:
                earnings_latest = max(cand_dates)
    except Exception:
        pass
    return tables, earnings_latest


def _redis_stats() -> dict:
    client = cache._get_redis()
    if client is None:
        return {
            "available": False,
            "used_memory_mb": None,
            "used_memory_human": None,
            "peak_memory_human": None,
            "total_keys": 0,
        }
    try:
        info = client.info("memory")
        used_b = info.get("used_memory", 0)
        return {
            "available": True,
            "used_memory_mb": round(used_b / (1024 * 1024), 2),
            "used_memory_human": info.get("used_memory_human"),
            "peak_memory_human": info.get("used_memory_peak_human"),
            "total_keys": int(client.dbsize()),
        }
    except Exception:
        return {
            "available": False,
            "used_memory_mb": None,
            "used_memory_human": None,
            "peak_memory_human": None,
            "total_keys": 0,
        }


@router.get("/monitor")
def ops_monitor(principal: Principal = Depends(require_tenant_admin)):
    """运维监控全景数据：仅 admin 角色可访问。"""
    st = metrics.data_status()
    tables, earnings_latest = _duckdb_tables_and_freshness()
    ingest_state = Path(os.environ.get("INGEST_STATE_PATH", str(_ROOT / "ingest_state.json")))

    return {
        "collected_at": datetime.now(_CST).strftime("%Y-%m-%d %H:%M:%S"),
        "operator": principal.user_id,
        "disk": _disk_stats(),
        "memory": _memory_stats(),
        "cpu": _cpu_stats(),
        "storage_files": _storage_files(),
        "tables": tables,
        "redis": _redis_stats(),
        "realtime": rt_store.get_realtime_status(db_latest_date=st.get("latest_date")),
        "freshness": {
            "kline_latest_date": st.get("latest_date"),
            "kline_start_date": st.get("earliest_date"),
            "n_codes": st.get("n_codes", 0),
            "n_rows": st.get("n_rows", 0),
            "earnings_latest_date": earnings_latest,
            "ingest_state_updated_at": _fmt_mtime(ingest_state),
        },
    }
