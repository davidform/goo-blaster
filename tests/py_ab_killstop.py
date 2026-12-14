#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""⏸ 一般擊殺頓幀的難度 A/B —— v0.9.91 新增（診斷工具，不在 run_tests.sh 裡）。

為什麼要有這支：頓幀是打擊感系列裡唯一會動到「真實時間節奏」的一項——
頓幀期間整個模擬（含玩家）都停，但玩家的手指沒停。要確認：
  1. 畫面被凍結的真實時間比例（設計上限約 7%）
  2. 笨bot的成績有沒有變（陣亡率、掉心、遊戲時間每分鐘擊殺）

方法（AGENTS.md 第 3 節第 5 條）：A、B 兩版**在同一個 asyncio.gather 裡**跑，搶同樣的 CPU。
bot 與 py_balance.py 的 DUMB 逐字相同。凍結比例用 rAF 計數：G.hitstop>0 的幀數 ÷ 總幀數。

用法：
  python3 tests/py_ab_killstop.py <A 版目錄> <B 版目錄> [-n每組次數] [-w每局牆鐘秒數] [關數...]
  例：python3 tests/py_ab_killstop.py /tmp/base /home/user/goo-blaster -n4 -w90 1 7 20

⚠ v0.9.91 實測的雜訊（第 7 關、每組 8 局）：同一版跨批次的平均存活 50～83 遊戲秒；
  四批 A/B 的方向是 +、+、−、−。**這支工具分辨不出 ±15% 以內的存活差異**——
  它可靠的輸出是「凍結%」（直接量，不受 bot 運氣影響）。要比難度請把局數加大，並且一定要同批次。
"""
import http.server, socketserver, threading, functools, sys, asyncio, os
from statistics import mean, pstdev
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from py_balance import DUMB

COUNT = """
  window.__fr = 0; window.__frozen = 0;
  (function f(){ if (G && G.running && !G.paused) { window.__fr++; if (G.hitstop > 0) window.__frozen++; }
    requestAnimationFrame(f); })();
"""


def serve(d):
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=d)
    h.log_message = lambda *a: None
    s = socketserver.ThreadingTCPServer(("127.0.0.1", 0), h)
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s.server_address[1]


async def run_one(browser, tag, port, lv, wall):
    c = await browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True, locale="en-US")
    pg = await c.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    try:
        await pg.goto(f"http://127.0.0.1:{port}/index.html")
        await pg.wait_for_function("typeof start==='function'", timeout=60000)
        await pg.evaluate("(l)=>{ META={}; LV_IDX=l; start(); }", lv - 1)
        await pg.wait_for_timeout(200)
        await pg.evaluate(COUNT); await pg.evaluate(DUMB)
        waited = 0; r = None
        while waited < wall * 1000:
            await pg.wait_for_timeout(1500); waited += 1500
            r = await pg.evaluate("""()=>({over:!!G.over,win:!!G.win,t:G.t,hearts:G.P.hearts,max:G.P.maxHearts,
                kills:G.kills,fr:window.__fr,frozen:window.__frozen,build:BUILD})""")
            if r["over"]: break
        r.update(tag=tag, lv=lv, errs=len(errs))
        return r
    finally:
        await pg.close(); await c.close()


async def main_async(roots, levels, reps, wall):
    ports = {k: serve(v) for k, v in roots.items()}
    tasks = [(k, lv) for lv in levels for _ in range(reps) for k in roots]
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        res = await asyncio.gather(*[run_one(b, k, ports[k], lv, wall) for k, lv in tasks], return_exceptions=True)
        await b.close()
    return res


def main():
    a, bdir = sys.argv[1], sys.argv[2]
    reps, wall, levels = 3, 90, []
    for x in sys.argv[3:]:
        if x.startswith("-n"): reps = int(x[2:])
        elif x.startswith("-w"): wall = int(x[2:])
        else: levels.append(int(x))
    levels = levels or [1, 7, 20]
    res = asyncio.run(main_async({"A": a, "B": bdir}, levels, reps, wall))
    bad = [r for r in res if isinstance(r, Exception)]
    for e in bad: print("例外：", e)
    ok = [r for r in res if not isinstance(r, Exception)]
    print(f"{'關':>3} {'版':>2} {'build':>8} {'局':>2} {'陣亡':>4} {'通關':>4} {'掉心/遊戲分':>10} {'擊殺/遊戲分':>10} {'凍結%':>6} {'遊戲秒':>6} {'±':>5}  每局遊戲秒")
    for lv in levels:
        for k in ("A", "B"):
            rs = [r for r in ok if r["lv"] == lv and r["tag"] == k]
            if not rs: continue
            dead = sum(1 for r in rs if r["over"] and not r["win"]); win = sum(1 for r in rs if r["win"])
            lost = mean((r["max"] - r["hearts"]) / max(r["t"], 1) * 60 for r in rs)
            kpm = mean(r["kills"] / max(r["t"], 1) * 60 for r in rs)
            fz = mean(r["frozen"] / max(r["fr"], 1) * 100 for r in rs)
            print(f"{lv:>3} {k:>2} {rs[0]['build']:>8} {len(rs):>2} {dead:>4} {win:>4} {lost:>10.2f} {kpm:>10.1f} {fz:>6.1f} {mean(r['t'] for r in rs):>6.1f} {pstdev([r['t'] for r in rs]):>5.1f}  """
  + " ".join(f"{r['t']:.0f}" for r in rs)
                  + (f"  pageerror {sum(r['errs'] for r in rs)}" if any(r['errs'] for r in rs) else ""))


if __name__ == "__main__":
    main()
