"""tushare 网关体检：一眼看清「域名通不通 / token 有没有效 / 到底该找谁」。

背景：2026-10-30 起代理网关（fastapic.stockai888.top）边缘一直返回 502，CI 日志里
只留下被掩码的 `HTTP 502 <!DOCTYPE html>`，分不清是 token 过期、网关挂了还是网络
问题，连挂了三天才定位。本脚本把两层证据拆开打印：

  [1/2] 域名可达性  —— 只看边缘/应用有没有响应（无需 token）
  [2/2] token 鉴权   —— 带 token 打一次 trade_cal，看 code/msg

判读规则：
  * 边缘 5xx（server=cloudflare + cf-ray）-> 代理源站挂了，跟 token 无关
  * HTTP 200 但 code != 0（如 40101「您的token不对」）/ HTTP 401、403 -> token 问题
  * 连接超时/DNS 失败 -> 你这边或代理的网络问题

用法（本地或 runner 均可）：
  uv run python scripts/check_gateway.py                 # 单次体检
  uv run python scripts/check_gateway.py --wait 600      # 抖动时最多轮询 10 分钟
  uv run python scripts/check_gateway.py --url https://backup.stockai888.top

退出码：0 正常；2 token 失效/配置错（重试无意义）；3 网关不可达（等满了仍失败）。
"""
from __future__ import annotations

import argparse
import os
import sys
import time

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

from src.data_collection import tushare_client as tsc

# Cloudflare 会对默认 python-requests UA 直接返 403/1010，用浏览器 UA 才看得到真实状态
_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
_PROBE_TIMEOUT = 30.0
_MAX_SLEEP = 60.0


def _resolve_url(explicit: str) -> str:
    """优先级：--url > TUSHARE_API_URL > tushare 官方默认地址（与抓取脚本同源）。"""
    if explicit:
        return explicit.rstrip("/")
    if tsc.TUSHARE_API_URL:
        return tsc.TUSHARE_API_URL.rstrip("/")
    return str(tsc._pro()._DataApi__http_url).rstrip("/")


def _probe_payload() -> dict:
    return {
        "api_name": "trade_cal",
        "token": tsc.TUSHARE_TOKEN,
        "params": {"exchange": "SSE", "start_date": "20250101", "end_date": "20250103"},
        "fields": "cal_date",
    }


def _host(url: str) -> str:
    return url.split("//", 1)[-1].split("/", 1)[0]


def _edge_status(url: str, timeout: float) -> tuple[bool, str]:
    """第 1 层：域名/边缘可达性（不需要 token）。

    返回 (是否可达, 说明)。4xx 说明应用层已响应（网关本身活着），5xx 多半是
    代理源站挂了；连接异常则是网络/DNS 问题。
    """
    import requests

    try:
        resp = requests.get(
            f"{url}/", timeout=timeout, headers={"User-Agent": _UA}, allow_redirects=False
        )
    except Exception as e:  # noqa: BLE001 - 网络异常层级不稳定，统一当作不可达
        return False, f"连接失败：{type(e).__name__}: {e}"

    server = resp.headers.get("server", "?")
    ray = resp.headers.get("cf-ray", "")
    tag = f"HTTP {resp.status_code} server={server}" + (f" cf-ray={ray}" if ray else "")
    if resp.status_code >= 500:
        hint = "（Cloudflare 边缘打不到源站，代理服务挂了）" if server.lower() == "cloudflare" else ""
        return False, f"{tag} -> 边缘/服务端 5xx{hint}"
    return True, f"{tag} -> 应用层已响应"


def _verdict_ok(url: str) -> tuple[int, str]:
    """第 2 层：带 token 探活。返回 (退出码, 说明)。"""
    try:
        tsc._probe_gateway_once(url, _probe_payload(), _PROBE_TIMEOUT)
    except tsc.TushareFatalError as e:
        return 2, f"token 无效/网关业务报错：{e}"
    except tsc._TransientProbeError as e:
        return 3, f"探活失败（瞬时类，可重试）：{e}"
    return 0, "code=0，token 有效、网关正常"


def main(argv: list | None = None) -> int:
    ap = argparse.ArgumentParser(description="tushare 网关 + token 体检")
    ap.add_argument("--url", default="", help="覆盖网关地址（默认取 TUSHARE_API_URL / 官方地址）")
    ap.add_argument("--wait", type=float, default=0.0, help="网关不可达时最多轮询等待的秒数")
    ap.add_argument("--timeout", type=float, default=_PROBE_TIMEOUT, help="单次请求超时（秒）")
    args = ap.parse_args(argv)

    if not tsc.TUSHARE_TOKEN:
        print("[FAIL] 环境变量 TUSHARE_TOKEN 未配置（或 .env 里没写）", flush=True)
        return 2

    url = _resolve_url(args.url)
    print(f"体检目标：{_host(url)}（token 长度 {len(tsc.TUSHARE_TOKEN)}）", flush=True)

    deadline = time.monotonic() + max(args.wait, 0.0)
    attempt = 0
    while True:
        attempt += 1
        if attempt > 1:
            print(f"--- 第 {attempt} 轮 ---", flush=True)

        edge_ok, edge_desc = _edge_status(url, min(args.timeout, 20.0))
        print(f"[1/2] 域名可达性  {edge_desc}", flush=True)

        code, detail = (3, "域名不可达，跳过 token 探活") if not edge_ok else _verdict_ok(url)
        if edge_ok:
            print(f"[2/2] token 鉴权  {detail}", flush=True)

        if code == 0:
            print(f"[OK] 网关正常 -> {_host(url)}", flush=True)
            return 0
        if code == 2:
            # 鉴权类错误重试无意义：token 过期/网关改了鉴权方式，直接失败
            print(f"[FAIL] 需要人处理 -> {detail}", flush=True)
            return 2

        if not args.wait or time.monotonic() >= deadline:
            print(f"[FAIL] 网关不可达（已探测 {attempt} 轮，等待上限 {args.wait:.0f}s）", flush=True)
            return 3

        remaining = deadline - time.monotonic()
        wait = min(_MAX_SLEEP, tsc._backoff_delay(attempt))
        wait = max(1.0, min(wait, remaining))
        print(f"... {wait:.0f}s 后重试（剩余 {remaining:.0f}s）", flush=True)
        time.sleep(wait)


if __name__ == "__main__":
    sys.exit(main())
