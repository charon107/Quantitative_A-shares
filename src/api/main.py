"""FastAPI 应用入口。

- `/api/*`：JSON 接口（看板数据）
- `/`：托管前端构建产物 `frontend/dist`（存在时）。开发期前端跑 Vite dev server，
  此处仅提供 API；生产期由本进程同时托管静态文件与 API（单进程单端口）。

启动：
    uv run uvicorn src.api.main:app --host 0.0.0.0 --port 8501
"""
from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from src.api.routes import analytics, auth, earnings_calendar, export, market, ops, paper, rankings, realtime, screening, sql, stocks, tenants
from src.auth import config as auth_config
from src.realtime import poller as rt_poller

DIST_DIR = Path(__file__).resolve().parents[2] / "frontend" / "dist"


@asynccontextmanager
async def lifespan(app: FastAPI):
    """启动期校验（规范书 §7.12）：AUTH_MODE=jwt 时 JWT_SECRET 必填，缺失拒绝启动。"""
    auth_config.validate_startup()
    stop_event = asyncio.Event()
    poller_task = None
    # 单测环境不拉起外网后台轮询
    if "PYTEST_CURRENT_TEST" not in os.environ:
        poller_task = asyncio.create_task(rt_poller.run_poller(stop_event))
    try:
        yield
    finally:
        stop_event.set()
        if poller_task is not None:
            poller_task.cancel()
            try:
                await poller_task
            except asyncio.CancelledError:
                pass


app = FastAPI(title="A股股价看板 API", version="2.0.0", lifespan=lifespan)

# 开发期允许 Vite dev server 跨域；生产期同源，CORS 无害。
# allow_credentials=True：refresh 走 HttpOnly Cookie（§7.11），跨域时必须允许携带凭证。
_origins = os.environ.get("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in _origins if o.strip()],
    allow_methods=["GET", "POST", "DELETE", "PATCH"],
    allow_headers=["*"],
    allow_credentials=True,
)
# 对 ≥ 1KB 的 JSON/静态响应启用 GZip 压缩，大幅降低公网传输耗时
app.add_middleware(GZipMiddleware, minimum_size=1000)

# API 路由统一挂在 /api 下
app.include_router(market.router, prefix="/api")
app.include_router(stocks.router, prefix="/api")
app.include_router(rankings.router, prefix="/api")
app.include_router(screening.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(realtime.router, prefix="/api")
app.include_router(ops.router, prefix="/api")
app.include_router(earnings_calendar.router, prefix="/api")
app.include_router(export.router, prefix="/api")
app.include_router(sql.router, prefix="/api")
app.include_router(paper.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(tenants.router, prefix="/api")


@app.get("/api/health")
def health():
    return {"status": "ok"}


# 静态前端（构建产物存在时）。务必在 API 路由之后挂载根路径。
if DIST_DIR.exists():
    # 独立运维监控路径 /ops（SPA 前端路由入口，不出现在主站导航中）
    @app.get("/ops", include_in_schema=False)
    @app.get("/ops/{_rest:path}", include_in_schema=False)
    def ops_spa(_rest: str = ""):
        return FileResponse(DIST_DIR / "index.html")

    app.mount("/", StaticFiles(directory=str(DIST_DIR), html=True), name="frontend")
