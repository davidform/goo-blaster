"""✨ 命中星芒 —— v0.9.89 新增。

為什麼要有這支測試：
  v0.9.89 在子彈打中敵人的那一點畫一個白色四芒星＋小環（0.12 秒）。這是**純視覺**，
  最重要的承諾是「不碰遊戲的亂數」：burst() 用 Math.random，如果星芒也用，
  之後每一個敵人的生成、爆擊、卡池都會跟上一版錯開一格——難度測試與 A/B 基準會無聲地漂掉。

  1. hitSpark() 呼叫 100 次，Math.random 被呼叫 0 次
  2. 子彈真的打中時產生 1 個星芒，位置在敵人表面（距中心 0.8r）、朝子彈那一側
  3. 固定步長 1/60：0.12 秒（約 8 步）後消失
  4. 上限 24 個，滿了丟最舊的
  5. 讀畫素：星芒那一塊跟原本明顯不同（第一版只畫白色，淺色地面上幾乎看不見）；draw() 前後變換矩陣與 lineCap 不變
  6. 邊角：G.HIT 不存在時 hitSpark 不丟錯；24 個星芒＋140 隻敵人畫面不丟錯

用法：python3 tests/py_hit_spark.py
"""
import http.server, socketserver, threading, functools, sys
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 9021  # 2026-12-15：原本 9020 與 py_candy_buttons 撞埠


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
        pg.wait_for_function("typeof start==='function' && typeof hurtEnemy==='function'", timeout=60000)
        print(f"版本 {pg.evaluate('BUILD')}")
        pg.evaluate(SETUP)
        pg.evaluate("window.__e.maxhp = window.__e.hp = 1e9; window.__e.spd = 0;")

        print("1. 不碰遊戲亂數")
        n = pg.evaluate("""() => { const orig = Math.random; let c = 0; Math.random = () => { c++; return orig(); };
          try { for (let i = 0; i < 100; i++) hitSpark(i, i, i / 10); } finally { Math.random = orig; }
          G.HIT.length = 0; return c; }""")
        check(n == 0, f"hitSpark 100 次，Math.random 被呼叫 {n} 次（應為 0）")

        print("2. 子彈打中 → 星芒在敵人表面、朝子彈那一側")
        r = pg.evaluate("""() => { const e = window.__e; G.HIT.length = 0; G.B.length = 0;
          shoot(e.x - 60, e.y, 0, 600, 1, 5, 200); const mine = G.B[0]; let n = 0;
          while (!G.HIT.length && n < 60) { G.B = G.B.filter(q => q === mine); update(1 / 60, 1 / 60); n++; }
          const h = G.HIT[0]; if (!h) return null;
          return { n: G.HIT.length, d: Math.hypot(h.x - e.x, h.y - e.y) / e.r, side: h.x < e.x, steps: n }; }""")
        check(r is not None and r["n"] == 1, f"打中後產生 1 個星芒（{r}）")
        if r:
            check(abs(r["d"] - 0.8) < 0.02 and r["side"], f"距中心 {r['d']:.2f}r（0.8）、在子彈來的左側 {r['side']}")

        print("3. 0.12 秒後消失（固定步長）")
        k = pg.evaluate("""() => { G.HIT.length = 0; G.B.length = 0; hitSpark(0, 0, 0); let n = 0;
          while (G.HIT.length && n < 120) { G.B.length = 0; update(1 / 60, 1 / 60); n++; }
          return [n, speedScale()]; }""")
        check(6 <= k[0] <= 9 and k[1] == 1, f"{k[0]} 步後消失（約 0.12 秒 = 7～8 步；節奏 {k[1]}）")

        print("4. 上限 24 個")
        r = pg.evaluate("""() => { G.HIT.length = 0; for (let i = 0; i < 50; i++) hitSpark(i, 0, 0);
          return [G.HIT.length, G.HIT[0].x, G.HIT[23].x]; }""")
        check(r == [24, 26, 49], f"50 個之後剩 {r[0]} 個、保留最新的（{r[1]}～{r[2]}）")

        print("5. 畫素與繪圖狀態")
        r = pg.evaluate("""() => { const e = window.__e, dpr = cv.width / W; G.HIT.length = 0;
          const x = e.x - e.r - 20, y = e.y - 60;           // 空地上，避開敵人與影子
          const sx = Math.round((W / 2 + x - G.cam.x) * dpr), sy = Math.round((H / 2 + y - G.cam.y) * dpr);
          const grab = () => Array.from(ctx.getImageData(sx - 12, sy - 12, 24, 24).data);
          draw(); const a = grab();
          hitSpark(x, y, 0); G.HIT[0].t = .03; const m0 = ctx.getTransform(); draw();
          const m1 = ctx.getTransform(), bb = grab(), cap = ctx.lineCap; G.HIT.length = 0;
          let diff = 0; for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i]-bb[i]) + Math.abs(a[i+1]-bb[i+1]) + Math.abs(a[i+2]-bb[i+2]);
          return { diff: diff / (a.length / 4), same: m0.a === m1.a && m0.d === m1.d && m0.e === m1.e && m0.f === m1.f, cap }; }""")
        check(r["diff"] >= 30, f"星芒那一塊跟原本的平均色差 {r['diff']:.1f}（≥ 30；只畫白色時實測 13.2）")
        check(r["same"] and r["cap"] == "butt", f"矩陣平衡 {r['same']}、lineCap 還原為 butt（{r['cap']}）")

        print("6. 邊角")
        r = pg.evaluate("""() => { const keep = G.HIT; let ok1 = true; try { delete G.HIT; hitSpark(0, 0, 0); draw(); } catch (e) { ok1 = String(e); }
          G.HIT = keep; const P = G.P;
          for (let i = 0; i < 140; i++) { spawnEnemy(['slime','bunny','drone','bomber'][i % 4], 1);
            const e = G.E[G.E.length - 1]; e.x = P.x + (i % 14) * 24 - 160; e.y = P.y + Math.floor(i / 14) * 24 - 120; }
          for (let i = 0; i < 30; i++) hitSpark(P.x + i * 5, P.y, i);
          let ok2 = true; try { for (let i = 0; i < 5; i++) draw(); } catch (e) { ok2 = String(e); }
          return [ok1, ok2, G.HIT.length]; }""")
        check(r[0] is True, f"G.HIT 不存在時不丟錯（{r[0]}）")
        check(r[1] is True and r[2] == 24, f"24 個星芒＋140 隻敵人畫面不丟錯（{r[1]}、{r[2]} 個）")

        check(not errs, f"沒有 pageerror（{errs[:2]}）")
        b.close()
    httpd.shutdown()
    if fails:
        print(f"\n❌ 失敗 {len(fails)} 項"); sys.exit(1)
    print("\n✅ 全部通過")


if __name__ == "__main__":
    main()
