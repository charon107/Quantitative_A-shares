"""check_gateway 体检脚本测试：三层结论（正常 / token 失效 / 网关不可达）与退出码。

回归背景：2026-10-30 代理网关边缘 502 连挂三天，CI 日志里只剩被掩码的
`HTTP 502 <!DOCTYPE html>`，无法区分 token 过期与网关宕机。本脚本负责把这两类
证据拆开，并给出可被 workflow 直接消费的退出码（0/2/3）。
"""
import importlib

import pytest

cg = importlib.import_module("scripts.check_gateway")


class FakeResponse:
    def __init__(self, status_code=200, body=None, text="", headers=None):
        self.status_code = status_code
        self._body = body if body is not None else {"code": 0, "data": {}}
        self.text = text
        self.headers = headers or {}

    def json(self):
        return self._body


@pytest.fixture()
def gateway(monkeypatch):
    """搭好两层请求：edge(get) / 探活(post)。传序列，耗尽后重复最后一个。"""
    monkeypatch.setattr(cg.tsc, "TUSHARE_TOKEN", "x" * 87)
    monkeypatch.setattr(cg.tsc, "TUSHARE_API_URL", "https://gw.example.com")
    # 假时钟：sleep 直接推进 monotonic，让 --wait 循环不真的等待
    clock = {"now": 0.0}
    monkeypatch.setattr(cg.time, "monotonic", lambda: clock["now"])

    def fake_sleep(seconds):
        clock["now"] += seconds

    monkeypatch.setattr(cg.time, "sleep", fake_sleep)

    state = {"get": 0, "post": 0, "urls": []}

    def install(edge=(), probe=()):
        def seq_pick(seq, i):
            seq = list(seq)
            return seq[min(i, len(seq) - 1)]

        def fake_get(url, timeout=None, headers=None, allow_redirects=True):
            state["get"] += 1
            state["urls"].append(("GET", url))
            item = seq_pick(edge, state["get"] - 1)
            if isinstance(item, Exception):
                raise item
            return item

        def fake_post(url, json=None, timeout=None):
            state["post"] += 1
            state["urls"].append(("POST", url))
            item = seq_pick(probe, state["post"] - 1)
            if isinstance(item, Exception):
                raise item
            return item

        monkeypatch.setattr("requests.get", fake_get)
        monkeypatch.setattr("requests.post", fake_post)
        return state

    return install


def test_ok_when_edge_and_token_fine(gateway, capsys):
    state = gateway(edge=[FakeResponse(405, headers={"server": "cloudflare"})],
                    probe=[FakeResponse()])

    assert cg.main([]) == 0
    out = capsys.readouterr().out
    assert "应用层已响应" in out and "token 有效" in out
    # 探活走的是 {url}/trade_cal，与 assert_gateway_ok 保持一致
    assert ("POST", "https://gw.example.com/trade_cal") in state["urls"]


def test_exit_2_when_token_rejected(gateway, capsys):
    gateway(
        edge=[FakeResponse(405)],
        probe=[FakeResponse(200, body={"code": 40101, "msg": "您的token不对"}, text="{}")],
    )

    assert cg.main([]) == 2
    out = capsys.readouterr().out
    assert "需要人处理" in out


def test_exit_2_when_401(gateway):
    gateway(edge=[FakeResponse(405)], probe=[FakeResponse(401, text='{"error":"Token 解析失败"}')])

    assert cg.main([]) == 2


def test_exit_3_on_cloudflare_502(gateway, capsys):
    """本次故障现场：边缘 502 + cf-ray，应判定为网关不可达，而不是 token 问题。"""
    edge = FakeResponse(502, text="error code: 502",
                        headers={"server": "cloudflare", "cf-ray": "abc123-SJC"})
    state = gateway(edge=[edge], probe=[FakeResponse()])

    assert cg.main([]) == 3
    out = capsys.readouterr().out
    assert "cf-ray=abc123-SJC" in out and "代理服务挂了" in out
    assert state["post"] == 0  # 边缘就挂了，不必再花一次带 token 的请求


def test_exit_3_on_connect_error(gateway):
    gateway(edge=[ConnectionError("dns fail")], probe=[FakeResponse()])

    assert cg.main([]) == 3


def test_wait_retries_transient_then_succeeds(gateway):
    state = gateway(
        edge=[FakeResponse(502, headers={"server": "cloudflare"}), FakeResponse(405)],
        probe=[FakeResponse()],
    )

    assert cg.main(["--wait", "600"]) == 0
    assert state["get"] == 2 and state["post"] == 1


def test_wait_does_not_retry_auth_failure(gateway):
    """token 类错误重试无意义：即使 --wait 很大也立刻退出。"""
    state = gateway(edge=[FakeResponse(405)],
                    probe=[FakeResponse(401, text="nope")])

    assert cg.main(["--wait", "600"]) == 2
    assert state["post"] == 1


def test_missing_token_exits_2(monkeypatch, capsys):
    monkeypatch.setattr(cg.tsc, "TUSHARE_TOKEN", "")

    assert cg.main([]) == 2
    assert "TUSHARE_TOKEN 未配置" in capsys.readouterr().out


def test_url_override_wins(monkeypatch, gateway):
    state = gateway(edge=[FakeResponse(405)], probe=[FakeResponse()])

    assert cg.main(["--url", "https://backup.example.com/"]) == 0
    assert ("GET", "https://backup.example.com/") in state["urls"]
    assert ("POST", "https://backup.example.com/trade_cal") in state["urls"]
