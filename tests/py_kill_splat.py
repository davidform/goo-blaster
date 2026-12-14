"""💥 擊殺噴濺 —— v0.9.90 新增。

為什麼要有這支測試：
  v0.9.90 在敵人被打死時畫一圈果凍環＋6 顆果凍滴拋物線飛出（0.35 秒）。純視覺；
  跟 v0.9.89 的命中星芒一樣，最重要的承諾是**不碰遊戲亂數**（否則之後的生成/爆擊/卡池全部錯開一格）。
  果凍水漥（addGoo）會影響傷害加成，是遊戲機制，這一版沒有碰它。

  1. killSplat() 呼叫 100 次，Math.random 0 次
  2. 真的打死一隻敵人 → 產生 1 個噴濺，位置在敵人中心、顏色跟敵人種類一致
  3. 固定步長 1/60：0.35 秒（約 21 步）後消失
  4. 上限 16 個，保留最新的；核彈一次打死 140 隻也只留 16 個
  5. 讀畫素：噴濺那一塊跟原本明顯不同；draw() 前後變換矩陣不變
  6. 邊角：G.SPLAT 不存在不丟錯；Boss（半徑上限 60）不丟錯

用法：python3 tests/py_kill_splat.py
"""
import http.server, socketserver, threading, functools, sys
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 9050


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

        print("1. 不碰遊戲亂數")
        n = pg.evaluate("""() => { const orig = Math.random; let c = 0; Math.random = () => { c++; return orig(); };
          try { for (let i = 0; i < 100; i++) killSplat({ x: i, y: i, r: 15, type: 'bunny' }); } finally { Math.random = orig; }
          G.SPLAT.length = 0; return c; }""")
        check(n == 0, f"killSplat 100 次，Math.random 被呼叫 {n} 次（應為 0）")

        print("2. 真的打死一隻 → 1 個噴濺、位置與顏色正確")
        r = pg.evaluate("""() => { const e = window.__e; G.SPLAT.length = 0; e.hp = 1; hurtEnemy(e, 999, false);
          const q = G.SPLAT[0]; return { n: G.SPLAT.length, alive: G.E.includes(e), same: !!q && q.x === e.x && q.y === e.y,
            hue: q && q.hue, r: q && q.r, er: e.r }; }""")
        check(r["n"] == 1 and not r["alive"], f"打死後產生 {r['n']} 個噴濺（敵人已移除：{not r['alive']}）")
        check(r["same"] and r["hue"] == 282 and r["r"] == r["er"], f"在敵人中心、軟泥怪的顏色 282（{r['hue']}）、半徑 {r['r']}")

        print("3. 0.35 秒後消失（固定步長）")
        k = pg.evaluate("""() => { G.SPLAT.length = 0; G.E.length = 0; killSplat({ x: 0, y: 0, r: 15, type: 'slime' }); let n = 0;
          while (G.SPLAT.length && n < 200) { G.B.length = 0; update(1 / 60, 1 / 60); n++; }
          return [n, speedScale()]; }""")
        check(19 <= k[0] <= 23 and k[1] == 1, f"{k[0]} 步後消失（約 0.35 秒 = 21 步；節奏 {k[1]}）")

        print("4. 上限 16 個")
        r = pg.evaluate("""() => { G.SPLAT.length = 0; for (let i = 0; i < 40; i++) killSplat({ x: i, y: 0, r: 15, type: 'slime' });
          const a = [G.SPLAT.length, G.SPLAT[0].x, G.SPLAT[15].x]; G.SPLAT.length = 0; const P = G.P;
          for (let i = 0; i < 140; i++) { spawnEnemy('slime', 1); const e = G.E[G.E.length - 1]; e.x = P.x + (i % 14) * 24 - 160; e.y = P.y + Math.floor(i / 14) * 24 - 120; }
          for (let i = G.E.length - 1; i >= 0; i--) { const e = G.E[i]; if (e) killEnemy(e); }
          return a.concat([G.SPLAT.length, G.E.length]); }""")
        check(r[:3] == [16, 24, 39], f"40 個之後剩 {r[0]} 個、保留最新的（{r[1]}～{r[2]}）")
        check(r[3] == 16 and r[4] == 0, f"一次打死 140 隻：噴濺 {r[3]} 個（16）、敵人剩 {r[4]}")

        print("5. 畫素與繪圖狀態")
        r = pg.evaluate("""() => { const dpr = cv.width / W; G.SPLAT.length = 0; G.PT.length = 0; if (G.GOO) G.GOO.length = 0; G.E.length = 0;
          const x = G.P.x + 110, y = G.P.y - 90;
          const sx = Math.round((W / 2 + x - G.cam.x) * dpr), sy = Math.round((H / 2 + y - G.cam.y) * dpr), s = Math.round(40 * dpr);
          const grab = () => Array.from(ctx.getImageData(sx - s, sy - s, 2 * s, 2 * s).data);
          draw(); const a = grab();
          killSplat({ x, y, r: 16, type: 'slime' }); G.SPLAT[0].t = .1; const m0 = ctx.getTransform(); draw();
          const m1 = ctx.getTransform(), bb = grab(); G.SPLAT.length = 0;
          let diff = 0, px = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i]-bb[i]) + Math.abs(a[i+1]-bb[i+1]) + Math.abs(a[i+2]-bb[i+2]); diff += d; if (d > 40) px++; }
          return { px, same: m0.a === m1.a && m0.d === m1.d && m0.e === m1.e && m0.f === m1.f, area: a.length / 4 }; }""")
        check(r["px"] >= r["area"] * 0.04, f"噴濺那一塊有 {r['px']} 個畫素明顯改變（≥ 4% × {r['area']}）")
        check(r["same"], "draw() 前後變換矩陣相同")

        print("6. 邊角")
        r = pg.evaluate("""() => { const keep = G.SPLAT; let ok1 = true; try { delete G.SPLAT; killSplat({ x: 0, y: 0, r: 15, type: 'slime' }); draw(); } catch (e) { ok1 = String(e); }
          G.SPLAT = keep; let ok2 = true;
          try { killSplat({ x: G.P.x, y: G.P.y - 150, r: 120, boss: true, hue: 300 }); G.SPLAT[G.SPLAT.length - 1].t = .2; draw(); } catch (e) { ok2 = String(e); }
          return [ok1, ok2, G.SPLAT[G.SPLAT.length - 1].r]; }""")
        check(r[0] is True, f"G.SPLAT 不存在時不丟錯（{r[0]}）")
        check(r[1] is True and r[2] == 60, f"Boss 噴濺不丟錯、半徑上限 60（{r[1]}、{r[2]}）")

        check(not errs, f"沒有 pageerror（{errs[:2]}）")
        b.close()
    httpd.shutdown()
    if fails:
        print(f"\n❌ 失敗 {len(fails)} 項"); sys.exit(1)
    print("\n✅ 全部通過")


if __name__ == "__main__":
    main()
