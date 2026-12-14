"""⏸ 一般擊殺的短頓幀 —— v0.9.91 新增。

為什麼要有這支測試：
  v0.9.91 讓打死一般敵人時停 0.03 秒（約 2 幀），**每 2 秒遊戲時間最多一次**。
  上限是這一版的核心：第一版上限 0.4 秒，笨bot實測畫面有 7% 的真實時間是凍結的
  （等於整場戰鬥慢 7%，而且規律的停頓像卡頓）。有人日後覺得「不夠爽」把上限拿掉，
  這支測試要紅。

  1. 擊殺 → G.hitstop ≥ 0.03；2 秒（遊戲時間）內再擊殺不會再停；過了 2 秒會
  2. 既有頓幀不變：Boss 死亡 0.3、爆擊 0.045、主角受傷 0.07
  3. 最壞情況：每一幀都打死一隻、跑 1200 幀（固定步長），凍結的幀 ≤ 3%
  4. 上限用的是遊戲時間：頓幀期間 G.t 不會前進，所以不會因為「停著」就解除上限

用法：python3 tests/py_kill_stop.py
"""
import http.server, socketserver, threading, functools, sys
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 9080


class _Server(socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    last = None
    for port in range(PORT, PORT + 30):
        try:
            httpd = _Server(("127.0.0.1", port), handler)
        except OSError as e:
            last = e
            continue
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        return httpd, port
    raise last


SETUP = """
() => {
  META = {}; LV_IDX = 0; start();
  G.paused = false; G.hasMoved = true; DIAG.touch = 3;
  G.P.crit = 0;
  for (const w of G.waves) w.rate = 0;
  G.L.maxE = 0; G.bosses = []; G.bossDone = [];
  G.E.length = 0; G.EB.length = 0; G.B.length = 0; G.PT.length = 0;
  G.GEM.length = 0; G.CHEST.length = 0; G.TXT.length = 0; G.SHOCK.length = 0;
  if (G.GOO) G.GOO.length = 0;
  G.hitstop = 1e9;                         // 凍結 update，只剩 draw
  G.cam.shake = 0; G.cam.x = G.P.x; G.cam.y = G.P.y;
  G.P.iframe = 0; G.P.flash = 0; G.P.moving = 0; G.P.mvx = 1; G.P.mvy = 0; G.P.dashT = 0;
  spawnEnemy('slime', 1);
  const e = G.E[G.E.length - 1];
  e.x = G.P.x + 110; e.y = G.P.y; e.tier = 0; e.flash = 0; e.frozen = 0; e.slowT = 0;
  e.hp = e.maxhp; e.kb = 0;
  window.__e = e;
  return { r: e.r, dpr: cv.width / W };
}
"""

# 以「有敵人」與「沒有敵人」兩張畫面相減，量影子對地面的加深程度與身體頂端位置。




def main():
    fails = []

    def check(ok, msg):
        print(("  ✅ " if ok else "  ❌ ") + msg)
        if not ok:
            fails.append(msg)

    httpd, port = serve()
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(**({"channel": BROWSER_CHANNEL} if BROWSER_CHANNEL else {}))
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{port}/index.html")
        pg.wait_for_function("typeof start==='function' && typeof killEnemy==='function'", timeout=60000)
        print(f"版本 {pg.evaluate('BUILD')}")
        pg.evaluate(SETUP)
        KILL = """() => { spawnEnemy('slime', 1); const e = G.E[G.E.length - 1]; e.x = G.P.x + 200; e.y = G.P.y; killEnemy(e); }"""
        pg.evaluate(f"window.__kill = {KILL}")

        print("1. 擊殺頓幀與 2 秒上限")
        r = pg.evaluate("""() => { G.killStopT = undefined; G.hitstop = 0; G.t = 10;
          __kill(); const a = G.hitstop;
          G.hitstop = 0; G.t = 11.9; __kill(); const b = G.hitstop;
          G.hitstop = 0; G.t = 12.01; __kill(); const c = G.hitstop;
          G.hitstop = 1e9; return [a, b, c]; }""")
        check(abs(r[0] - 0.03) < 1e-9, f"第一次擊殺停 {r[0]} 秒（0.03）")
        check(r[1] == 0, f"1.9 秒後再擊殺不停（{r[1]}）")
        check(abs(r[2] - 0.03) < 1e-9, f"2.01 秒後再擊殺會停（{r[2]}）")

        print("2. 既有頓幀不變")
        r = pg.evaluate("""() => { const out = {};
          G.hitstop = 0; G.t = 100; G.killStopT = 100;
          spawnBoss({ ...BOSS_POOL[0], chIdx: 0 }); const bo = G.E.find(e => e.boss); killEnemy(bo); out.boss = G.hitstop;
          G.hitstop = 0; spawnEnemy('slime', 1); const e = G.E[G.E.length - 1]; e.x = G.P.x + 200; e.maxhp = e.hp = 1e9;
          G.P.crit = 1; hurtEnemy(e, 1, true); G.P.crit = 0; out.crit = G.hitstop;
          G.hitstop = 0; G.P.iframe = 0; G.P.hearts = 3; hurtPlayer(); out.hurt = G.hitstop;
          G.E.length = 0; G.E.push(window.__e); G.hitstop = 1e9; return out; }""")
        check(abs(r["boss"] - 0.3) < 1e-9, f"Boss 死亡 {r['boss']}（0.3）")
        check(abs(r["crit"] - 0.045) < 1e-9, f"爆擊 {r['crit']}（0.045）")
        check(abs(r["hurt"] - 0.07) < 1e-9, f"主角受傷 {r['hurt']}（0.07）")

        print("3. 最壞情況：每一幀都打死一隻")
        r = pg.evaluate("""() => { G.killStopT = undefined; G.hitstop = 0; G.P.iframe = 1e9; let frozen = 0, n = 0;
          for (; n < 1200; n++) {
            if (G.hitstop > 0) { G.hitstop -= 1 / 60; frozen++; continue; }   // 跟主迴圈一樣：頓幀時不呼叫 update
            __kill(); G.EB.length = 0; G.B.length = 0; update(1 / 60, 1 / 60);
          }
          G.hitstop = 1e9; return [frozen, n]; }""")
        check(r[0] / r[1] <= 0.03, f"凍結 {r[0]}/{r[1]} 幀 = {r[0] / r[1] * 100:.1f}%（≤ 3%；上限 0.4 秒的第一版是 7%）")

        print("4. 上限用遊戲時間")
        r = pg.evaluate("""() => { G.killStopT = undefined; G.hitstop = 0; G.t = 50; __kill();
          const t0 = G.t; for (let i = 0; i < 300; i++) { if (G.hitstop > 0) G.hitstop -= 1 / 60; }   // 只有真實時間在走
          const still = G.t === t0; G.hitstop = 0; __kill(); const b = G.hitstop; G.hitstop = 1e9; return [still, b]; }""")
        check(r[0] and r[1] == 0, f"頓幀期間 G.t 不前進 {r[0]}、之後馬上再擊殺仍受上限限制（{r[1]}）")

        check(not errs, f"沒有 pageerror（{errs[:2]}）")
        b.close()
    httpd.shutdown()
    if fails:
        print(f"\n❌ 失敗 {len(fails)} 項"); sys.exit(1)
    print("\n✅ 全部通過")


if __name__ == "__main__":
    main()
