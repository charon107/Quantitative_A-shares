"""运维监控接口（仅 admin 管理员角色可访问）。

采集服务器磁盘存储余量、数据库文件体积、DuckDB 各表行数、主机内存/CPU 负载、
Redis 内存与键数、盘中实时热层状态以及数据新鲜度。
"""
from __future__ import annotations

import json
import os
import shutil
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from src import cache, db, metrics
from src.auth.dependencies import audit_log, require_tenant_admin
from src.auth.models import Principal
from src.realtime import store as rt_store

router = APIRouter(prefix="/ops", tags=["ops"])

_GITHUB_REPO = os.environ.get("GITHUB_REPO", "charon107/Quantitative_A-shares")

_WORKFLOW_CATALOG: list[dict[str, Any]] = [
    {
        "id": "daily_ingest.yml",
        "name": "每日日线入库 DuckDB",
        "category": "数据入库",
        "schedule": "工作日 17:17 / 19:17 CST",
        "description": "从 Tushare 拉取最新交易日全市场日线、复权因子与人气榜，重算前复权写入 DuckDB，自动撮合模拟盘委托并预热 Redis。",
        "dangerous": False,
        "inputs": [],
    },
    {
        "id": "fundamentals_refresh.yml",
        "name": "财报日历 + 基本面财务刷新 + 逐年选股",
        "category": "财报与选股",
        "schedule": "每日 19:32（财报日历增量）· 5/9/11 月 5 日（全量）",
        "description": "负责更新「财报日历」（业绩预告/快报/正式财报）与基本面数据。不填参数跑全量+选股；填单日日期走财报日历单日增量；填起止日期走区间回补。",
        "dangerous": False,
        "inputs": [
            {"name": "full", "label": "全历史重建（仅首次或重建勾选）", "type": "boolean", "default": False, "required": False},
            {"name": "incremental_date", "label": "单日增量目标日", "type": "string", "placeholder": "YYYY-MM-DD（留空不走单日增量）", "required": False},
            {"name": "backfill_start", "label": "区间回补起始日", "type": "string", "placeholder": "YYYY-MM-DD（与结束日同填）", "required": False},
            {"name": "backfill_end", "label": "区间回补结束日（含）", "type": "string", "placeholder": "YYYY-MM-DD", "required": False},
        ],
    },
    {
        "id": "deploy_frontend.yml",
        "name": "前端构建部署",
        "category": "发版部署",
        "schedule": "仅手动触发",
        "description": "在 GitHub runner 上构建前端 dist 静态产物并覆盖同步至生产服务器（API 同进程托管，无需重启服务）。",
        "dangerous": False,
        "inputs": [],
    },
    {
        "id": "deploy_backend.yml",
        "name": "后端代码部署",
        "category": "发版部署",
        "schedule": "仅手动触发",
        "description": "将 main 分支打包为 git bundle 推至生产服务器，本地合并更新 Python 依赖并自动重启 api.service。",
        "dangerous": False,
        "inputs": [],
    },
    {
        "id": "db_backup.yml",
        "name": "DB 异地备份到 Hugging Face",
        "category": "容灾备份",
        "schedule": "每周日 02:41 CST",
        "description": "在服务器导出 zstd 压缩 parquet 快照，经 runner 中转上传至 Hugging Face 私有数据集实现异地容灾。",
        "dangerous": False,
        "inputs": [],
    },
    {
        "id": "valuation_backfill.yml",
        "name": "估值日频历史回填（一次性）",
        "category": "历史回填",
        "schedule": "仅手动触发（约 72 分钟）",
        "description": "全量回填 2013 年起的日频 PE/PB/总市值等估值表，耗时较长，仅在首次初始化或重建时执行。",
        "dangerous": True,
        "inputs": [],
    },
    {
        "id": "deploy_db.yml",
        "name": "部署全量日线快照 DB",
        "category": "灾备替换",
        "schedule": "仅手动触发",
        "description": "从指定 GitHub Release 下载全量 market.duckdb 快照，合并生产库非日线表后原子替换（旧库自动备份）。",
        "dangerous": True,
        "inputs": [
            {"name": "release_tag", "label": "GitHub Release Tag", "type": "string", "placeholder": "例如 db-snapshot-20261208", "required": True},
        ],
    },
]
_WORKFLOW_MAP = {w["id"]: w for w in _WORKFLOW_CATALOG}


def _github_token() -> str:
    return (os.environ.get("GITHUB_ACTIONS_TOKEN") or os.environ.get("GITHUB_TOKEN") or "").strip()


def _gh_headers(require_token: bool = False) -> dict[str, str]:
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "guanlan-ops-console",
    }
    tok = _github_token()
    if tok:
        headers["Authorization"] = f"Bearer {tok}"
    elif require_token:
        raise HTTPException(
            status_code=503,
            detail="服务器尚未配置 GITHUB_ACTIONS_TOKEN（请在生产环境 .env 或 systemd 中配置具备 Actions: Read and write 权限的 GitHub PAT 并重启 api）",
        )
    return headers


def _fetch_run_progress(jobs_url: str, status: str, started_at_raw: str | None) -> dict[str, Any]:
    """拉取进行中 run 的实时步骤进度（仅对 queued/in_progress 调用）。"""
    elapsed_sec: int | None = None
    if started_at_raw:
        try:
            dt = datetime.fromisoformat(started_at_raw.replace("Z", "+00:00"))
            elapsed_sec = max(0, int((datetime.now(timezone.utc) - dt).total_seconds()))
        except Exception:
            pass

    if status == "queued" or not jobs_url:
        return {
            "total_steps": 0,
            "completed_steps": 0,
            "current_step": "排队中，等待 GitHub Runner 分配…",
            "progress_pct": 6,
            "elapsed_sec": elapsed_sec,
        }

    try:
        req = urllib.request.Request(jobs_url, headers=_gh_headers(require_token=False))
        with urllib.request.urlopen(req, timeout=6) as resp:
            jdata = json.loads(resp.read().decode("utf-8"))
        jobs = jdata.get("jobs") or []
        steps: list[dict[str, Any]] = []
        for j in jobs:
            steps.extend(j.get("steps") or [])
        if not steps:
            return {
                "total_steps": 0,
                "completed_steps": 0,
                "current_step": "正在初始化执行环境…",
                "progress_pct": 10,
                "elapsed_sec": elapsed_sec,
            }
        total = len(steps)
        completed = sum(1 for s in steps if s.get("status") == "completed")
        running = next((s.get("name") for s in steps if s.get("status") == "in_progress"), None)
        pct = max(8, min(96, round(completed / total * 100))) if total > 0 else 10
        return {
            "total_steps": total,
            "completed_steps": completed,
            "current_step": running or "收尾清理中…",
            "progress_pct": pct,
            "elapsed_sec": elapsed_sec,
        }
    except Exception:
        return {
            "total_steps": 0,
            "completed_steps": 0,
            "current_step": "运行中…",
            "progress_pct": 15,
            "elapsed_sec": elapsed_sec,
        }


def _fetch_latest_runs() -> dict[str, dict[str, Any]]:
    """拉取仓库最近 30 条 Actions 运行记录，按 workflow 文件名归并最新一条；运行中附带实时步骤进度。"""
    url = f"https://api.github.com/repos/{_GITHUB_REPO}/actions/runs?per_page=30"
    req = urllib.request.Request(url, headers=_gh_headers(require_token=False))
    latest: dict[str, dict[str, Any]] = {}
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        for run in data.get("workflow_runs") or []:
            path = str(run.get("path") or "")
            wf_id = path.rsplit("/", 1)[-1]
            if wf_id in _WORKFLOW_MAP and wf_id not in latest:
                created_raw = run.get("created_at") or ""
                created_cst = created_raw
                try:
                    dt = datetime.fromisoformat(created_raw.replace("Z", "+00:00")).astimezone(_CST)
                    created_cst = dt.strftime("%Y-%m-%d %H:%M")
                except Exception:
                    pass
                run_status = run.get("status")
                progress = None
                if run_status in ("queued", "in_progress"):
                    progress = _fetch_run_progress(
                        run.get("jobs_url") or "",
                        run_status,
                        run.get("run_started_at") or created_raw,
                    )
                latest[wf_id] = {
                    "run_id": run.get("id"),
                    "status": run_status,                 # queued / in_progress / completed
                    "conclusion": run.get("conclusion"),  # success / failure / cancelled / None
                    "event": run.get("event"),
                    "created_at": created_cst,
                    "html_url": run.get("html_url"),
                    "progress": progress,
                }
    except Exception:
        pass
    return latest


class DispatchRequest(BaseModel):
    ref: str = "main"
    inputs: dict[str, Any] = {}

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


@router.get("/workflows")
def ops_workflows(principal: Principal = Depends(require_tenant_admin)):
    """列出所有 GitHub Actions workflow 说明、输入参数及最近一次运行状态。"""
    latest = _fetch_latest_runs()
    items = []
    for wf in _WORKFLOW_CATALOG:
        items.append(
            {
                **wf,
                "html_url": f"https://github.com/{_GITHUB_REPO}/actions/workflows/{wf['id']}",
                "last_run": latest.get(wf["id"]),
            }
        )
    return {
        "repo": _GITHUB_REPO,
        "dispatch_configured": bool(_github_token()),
        "workflows": items,
    }


@router.post("/workflows/{workflow_id}/dispatch")
def ops_dispatch_workflow(
    workflow_id: str,
    body: DispatchRequest,
    principal: Principal = Depends(require_tenant_admin),
):
    """通过 GitHub Actions workflow_dispatch API 触发指定 workflow（仅 admin）。"""
    wf = _WORKFLOW_MAP.get(workflow_id)
    if wf is None:
        raise HTTPException(status_code=404, detail=f"未知的 workflow：{workflow_id}")

    headers = _gh_headers(require_token=True)
    headers["Content-Type"] = "application/json"

    # 仅透传白名单中声明的 inputs，且过滤空字符串（避免覆写 workflow 默认行为）
    clean_inputs: dict[str, Any] = {}
    for spec in wf["inputs"]:
        name = spec["name"]
        val = body.inputs.get(name)
        if spec["type"] == "boolean":
            if val is not None:
                clean_inputs[name] = bool(val)
        else:
            sval = str(val).strip() if val is not None else ""
            if spec.get("required") and not sval:
                raise HTTPException(status_code=400, detail=f"缺少必填参数：{spec['label']} ({name})")
            if sval:
                clean_inputs[name] = sval

    payload: dict[str, Any] = {"ref": body.ref or "main"}
    if clean_inputs:
        payload["inputs"] = clean_inputs

    url = f"https://api.github.com/repos/{_GITHUB_REPO}/actions/workflows/{workflow_id}/dispatches"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            status_code = resp.status
    except urllib.error.HTTPError as exc:
        err_text = exc.read().decode("utf-8", errors="replace")[:300]
        raise HTTPException(
            status_code=502,
            detail=f"GitHub API 触发失败（HTTP {exc.code}）：{err_text}",
        ) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"连接 GitHub API 失败：{exc}") from exc

    audit_log(
        "ops_workflow_dispatch",
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        jti=principal.jti,
        detail=f"workflow={workflow_id} ref={payload['ref']} inputs={clean_inputs}",
    )
    return {
        "ok": True,
        "status": status_code,
        "workflow_id": workflow_id,
        "actions_url": f"https://github.com/{_GITHUB_REPO}/actions/workflows/{workflow_id}",
    }
