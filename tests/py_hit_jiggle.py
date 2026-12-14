"""🍮 中彈果凍抖動 —— v0.9.88 新增。

為什麼要有這支測試：
  v0.9.88 讓敵人中彈時身體像果凍一樣抖一下（先橫向壓扁、再彈回拉長、慢慢停）。
  這是**純視覺**：判定圓（x, y, r）、血量計算、遊戲時間都不能被它碰到——
  不加頓幀，所以難度不變。

  1. 中彈後 e.jig=1；還在抖的前半段（>0.5）再中彈不重來，後半段才重來
     （否則連續射擊時 jig 一直被拉回 1、sin(0)=0，敵人反而完全不動）
  2. hurtEnemy 不改 x / y / r（判定圓不變）
  3. 抖動約 0.22 秒內停下（固定步長呼叫 update；第一版用 G.t 量，平行負載下 G.t 與
     遊戲節奏 dt 脫鉤，量到 1.2 秒——是工具錯，不是功能錯）
  4. 讀真實畫素：壓扁的瞬間比靜止時寬 ≥ 8%，回彈拉長時窄 ≥ 4%
  5. draw() 不改 jig、變換矩陣平衡；Boss／140 隻敵人帶著 jig 畫都不丟錯

手法同 py_depth_fx：G.hitstop 設極大值凍結 update，在同一次 evaluate 裡設狀態 → draw() → 讀畫素；不爆擊。
用法：python3 tests/py_hit_jiggle.py
"""
import http.server, socketserver, threading, functools, sys
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 8990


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

WIDTH = """
(jig) => {
  const e = window.__e, dpr = cv.width / W;
  e.wob = 0; e.jig = jig; e.flash = 0;
  const sx = (wx) => Math.round((W / 2 + wx - G.cam.x) * dpr);
  const sy = (wy) => Math.round((H / 2 + wy - G.cam.y) * dpr);
  const x0 = sx(e.x - e.r * 2), x1 = sx(e.x + e.r * 2), y = sy(e.y);
  const row = () => { draw(); return ctx.getImageData(x0, y, x1 - x0, 1).data; };
  const a = row(); const keep = G.E.slice(); G.E.length = 0; const b = row(); G.E.push(...keep);
  let l = -1, r = -1;
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.abs(a[i]-b[i]) + Math.abs(a[i+1]-b[i+1]) + Math.abs(a[i+2]-b[i+2]);
    if (d > 30) { if (l < 0) l = i / 4; r = i / 4; }
  }
  return r - l;
}
"""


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
        pg.wait_for_function("typeof start==='function' && typeof hurtEnemy==='function'", timeout=60000)
        print(f"版本 {pg.evaluate('BUILD')}")
        pg.evaluate(SETUP)

        print("1. 中彈設定 jig；前半段不重來")
        r = pg.evaluate("""() => { const e = window.__e; e.maxhp = e.hp = 1e9; e.jig = 0;
          hurtEnemy(e, 1, true); const a = e.jig;
          e.jig = .9; hurtEnemy(e, 1, true); const b = e.jig;
          e.jig = .4; hurtEnemy(e, 1, true); const c = e.jig;
          return [a, b, c]; }""")
        check(r == [1, 0.9, 1], f"新中彈 → 1、抖到 0.9 時再中彈維持 0.9、抖到 0.4 時再中彈 → 1（{r}）")

        print("2. 判定圓不變")
        r = pg.evaluate("""() => { const e = window.__e, k = [e.x, e.y, e.r];
          for (let i = 0; i < 30; i++) { e.jig = (i % 7) / 7; hurtEnemy(e, 1, true); }
          return [k, [e.x, e.y, e.r]]; }""")
        check(r[0] == r[1], f"連打 30 發後 x/y/r 不變（{r[0]} → {r[1]}）")

        print("4. 畫素：壓扁變寬、回彈變窄")
        w0 = pg.evaluate(WIDTH, 0)
        wq = pg.evaluate(WIDTH, 5 / 6)       # sin(π/2)：橫向壓扁最大
        ws = pg.evaluate(WIDTH, 0.5)         # sin(3π/2)：回彈拉長
        check(wq >= w0 * 1.08, f"壓扁時寬 {wq}px ≥ 靜止 {w0}px × 1.08")
        check(ws <= w0 * 0.96, f"回彈時寬 {ws}px ≤ 靜止 {w0}px × 0.96")

        print("5. draw() 不改狀態、矩陣平衡、邊角不丟錯")
        r = pg.evaluate("""() => { const e = window.__e; const out = [];
          for (const j of [0, .1, .5, .83, 1]) { e.jig = j; draw(); out.push(e.jig === j); }
          const m = ctx.getTransform(); draw(); const m2 = ctx.getTransform();
          return out.every(Boolean) && m.a === m2.a && m.d === m2.d && m.e === m2.e && m.f === m2.f; }""")
        check(r, "draw() 不改 jig、變換矩陣前後相同")
        n = pg.evaluate("""() => { const P = G.P;
          for (let i = 0; i < 140; i++) { spawnEnemy(['slime','bunny','drone','bomber'][i % 4], 1);
            const e = G.E[G.E.length - 1]; e.x = P.x + (i % 14) * 24 - 160; e.y = P.y + Math.floor(i / 14) * 24 - 120; e.jig = (i % 10) / 10; }
          for (let i = 0; i < 5; i++) draw();
          const b = { ...window.__e, boss: true, hue: 300, r: 60, jig: .83, phase: 0, chIdx: 0 };
          let bossOk = true; try { G.E.push(b); draw(); } catch (err) { bossOk = String(err); }
          G.E.length = 0; G.E.push(window.__e); return [G.E.length, bossOk]; }""")
        check(n[1] is True, f"140 隻敵人＋帶 jig 的 Boss 畫面不丟錯（{n[1]}）")

        print("3. 約 0.22 秒內停下（固定步長 1/60 直接呼叫 update，不受機器負載影響）")
        r = pg.evaluate("""() => { const e = window.__e; e.spd = 0; e.jig = 1; let n = 0;
          const sc = speedScale();
          while (e.jig > 0 && n < 600) { G.B.length = 0; update(1 / 60, 1 / 60); n++; }   // 清掉主角自動射出的子彈，不然會再打中、把 jig 重設
          return [e.jig, n, sc]; }""")
        secs = r[1] / 60
        check(r[0] == 0 and 0.15 <= secs * r[2] <= 0.3,
              f"jig 歸零：{r[1]} 步 × 1/60 秒 × 節奏 {r[2]:.2f} ＝ {secs * r[2]:.3f} 秒（0.15～0.30）")

        check(not errs, f"沒有 pageerror（{errs[:2]}）")
        b.close()
    httpd.shutdown()
    if fails:
        print(f"\n❌ 失敗 {len(fails)} 項"); sys.exit(1)
    print("\n✅ 全部通過")


if __name__ == "__main__":
    main()
