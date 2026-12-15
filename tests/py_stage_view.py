#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""🏞️ 關卡卡片上方的小場景 —— v0.9.85 新增（第 49 支）。

為什麼要有這支測試：
  冒險頁的關卡卡片是一本「會分頁的書」（makeFolio / layoutFolios）：內容放不下就切成
  第 2 頁。v0.9.85 在卡片最上面加了一塊會長高的小場景——如果它算錯，最直接的後果是
  「小螢幕上關卡說明被擠到第 2 頁」，玩家只會覺得卡片變難用，不會知道是哪一版造成的。
  所以這支測試最重要的一條是 1：**有沒有這塊場景，頁數都必須一樣**。

  1. 四種螢幕（320×568、360×640、390×844、820×1180）：有場景 vs 把場景拿掉重排，頁數相同
  2. 一般手機上場景真的有高度（≥ 120px）而且畫出了東西（畫素不是單色）
  3. 50 關 ×（已通關／目前／未解鎖）都畫得出來、不丟錯
  4. 未解鎖的關卡有一層霧：同一關，鎖住時的畫面對比度比解鎖時低
  5. 看得見時會動（重畫次數增加）；切到主畫面後停止重畫、迴圈改成每 0.5 秒才醒一次；切回來恢復
     ⚠ 只數「重畫次數」抓不到「迴圈還在每幀空轉」——看不見時畫布寬度是 0，會在畫之前就 return。
        所以另外數 STAGE_VIEW.ticks（迴圈醒來的次數）：1.5 秒內 ≤ 6 次才算真的在休息。
  6. 系統「減少動態效果」：畫完第一張就不再重畫
  7. 按下開始遊戲之後，場景停止重畫（不跟遊戲搶 CPU）
  8. 11 種語言 × 兩種小手機 × 第 1／50 關：頁數同樣不受場景影響（說明文字長短差很多）
  9. 視窗改變大小（手機轉橫／分割畫面）：畫布跟著換尺寸，不會拉伸或停在舊尺寸

⚠ 手法：等待一律用「輪詢直到條件成立或逾時」，不用固定毫秒（AGENTS.md 第 3 節第 1 條）；
   「停止重畫」用「先等夠長的真實時間、再確認計數沒變」——這是唯一需要固定等待的地方，
   而且等待的方向是安全的（負載越重，越不可能誤判成「有在重畫」）。

用法：python3 tests/py_stage_view.py
"""
import http.server, socketserver, threading, functools, sys, time
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 8991  # 2026-12-15：原本 8990 與 py_hit_jiggle 撞埠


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


OPEN = """
([prog, sel]) => {
  PROGRESS = prog; SEL_IDX = sel; setHubPage('adventure'); renderStage();
}
"""

PAGES = """
() => {
  layoutFolios();
  const withView = FOLIO_STATE.get('stage').pages.length;
  const v = document.querySelector('#stageInfo .stageView');
  const h = v ? v.getBoundingClientRect().height : -1;
  if (v) v.remove();
  layoutFolios();
  const without = FOLIO_STATE.get('stage').pages.length;
  renderStage(); layoutFolios();
  return { withView, without, h };
}
"""

STATS = """
() => {
  const c = document.querySelector('#stageInfo .stageView canvas');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0, s = 0, s2 = 0;
  for (let i = 0; i < d.length; i += 16) { const l = (d[i] + d[i+1] + d[i+2]) / 3; n++; s += l; s2 += l * l; }
  const m = s / n;
  return { w: c.width, h: c.height, sd: Math.sqrt(Math.max(0, s2 / n - m * m)) };
}
"""

ALL = """
() => {
  const c = document.createElement('canvas'); c.width = 330; c.height = 200;
  const x = c.getContext('2d'); let n = 0;
  const keep = [PROGRESS, STAGE_VIEW.frontier];
  for (const prog of [1, 25, 51]) {
    PROGRESS = prog; STAGE_VIEW.frontier = Math.min(prog - 1, LEVELS.length - 1);
    for (let i = 0; i < LEVELS.length; i++) {
      for (const t of [0, 0.37, 1.9]) { x.clearRect(0, 0, 330, 200); drawStageView(x, 330, 200, i, t); n++; }
    }
  }
  [PROGRESS, STAGE_VIEW.frontier] = keep;
  return n;
}
"""

FOG = """
(i) => {
  const c = document.createElement('canvas'); c.width = 330; c.height = 200;
  const x = c.getContext('2d');
  const sd = () => { const d = x.getImageData(0, 0, 330, 200).data; let n = 0, s = 0, s2 = 0;
    for (let k = 0; k < d.length; k += 16) { const l = (d[k] + d[k+1] + d[k+2]) / 3; n++; s += l; s2 += l * l; }
    const m = s / n; return Math.sqrt(s2 / n - m * m); };
  const keep = [PROGRESS, STAGE_VIEW.frontier];
  PROGRESS = 51; STAGE_VIEW.frontier = 49; drawStageView(x, 330, 200, i, 0); const open = sd();
  PROGRESS = 1;  STAGE_VIEW.frontier = 0;  drawStageView(x, 330, 200, i, 0); const locked = sd();
  [PROGRESS, STAGE_VIEW.frontier] = keep;
  return { open, locked };
}
"""


def frames(pg):
    return pg.evaluate("STAGE_VIEW.frames")


def wait_more(pg, n0, timeout=20):
    t = time.time()
    while time.time() - t < timeout:
        if frames(pg) > n0 + 3:
            return True
        time.sleep(0.1)
    return False


def main():
    httpd, port = serve()
    fails = []

    def check(ok, msg):
        print(("  ✅ " if ok else "  ❌ ") + msg)
        if not ok:
            fails.append(msg)

    url = f"http://127.0.0.1:{port}/index.html"
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel=BROWSER_CHANNEL)
        errs = []

        print("1. 有沒有場景，頁數都一樣（不把說明擠到第 2 頁）")
        for vw, vh in [(320, 568), (360, 640), (390, 844), (820, 1180)]:
            c = b.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=2, locale="en-US")
            pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(url)
            pg.wait_for_function("typeof renderStage==='function' && typeof G!=='undefined'", timeout=60000)
            for prog, sel in [(1, 0), (11, 9), (51, 49)]:
                pg.evaluate(OPEN, [prog, sel])
                r = pg.evaluate(PAGES)
                check(r["withView"] == r["without"],
                      f"{vw}×{vh} 第{sel+1}關：有場景 {r['withView']} 頁＝沒場景 {r['without']} 頁（場景高 {r['h']:.0f}px）")
            c.close()

        c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="en-US")
        pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url)
        pg.wait_for_function("typeof renderStage==='function' && typeof G!=='undefined'", timeout=60000)
        print(f"版本 {pg.evaluate('BUILD')}")
        pg.evaluate(OPEN, [11, 9])

        print("2. 一般手機上看得到、而且畫出了東西")
        pg.wait_for_function("STAGE_VIEW.frames > 2", timeout=20000)
        st = pg.evaluate(STATS)
        check(st["h"] / 2 >= 120, f"場景高度 ≥ 120px（{st['h']/2:.0f}px）")
        check(st["sd"] > 12, f"畫素不是單色（亮度標準差 {st['sd']:.1f} > 12）")

        print("3. 50 關 × 三種進度都畫得出來")
        n = pg.evaluate(ALL)
        check(n == 50 * 3 * 3 and not errs, f"畫了 {n} 張、pageerror {len(errs)}")

        print("4. 未解鎖有霧")
        for i in (6, 24, 49):
            f = pg.evaluate(FOG, i)
            check(f["locked"] < f["open"] * 0.8, f"第{i+1}關 鎖住對比 {f['locked']:.1f} < 解鎖 {f['open']:.1f}×0.8")

        print("5. 看得見才重畫")
        check(wait_more(pg, frames(pg)), "冒險頁：持續重畫")
        pg.evaluate("setHubPage('home')")
        time.sleep(0.4)
        n0 = frames(pg); k0 = pg.evaluate("STAGE_VIEW.ticks"); time.sleep(1.5)
        n1 = frames(pg); k1 = pg.evaluate("STAGE_VIEW.ticks")
        check(n1 == n0, f"切到主畫面後停止重畫（{n0} → {n1}）")
        check(k1 - k0 <= 6, f"切到主畫面後迴圈在休息：1.5 秒只醒 {k1 - k0} 次（≤ 6）")
        pg.evaluate("setHubPage('adventure')")
        check(wait_more(pg, n1), "切回冒險頁後恢復重畫")

        print("7. 開始遊戲後停止重畫")
        pg.click("#btnPlay", no_wait_after=True)
        pg.wait_for_function("G.running === true", timeout=30000)
        time.sleep(0.4)
        n0 = frames(pg); k0 = pg.evaluate("STAGE_VIEW.ticks"); time.sleep(1.5)
        n1 = frames(pg); k1 = pg.evaluate("STAGE_VIEW.ticks")
        check(n1 == n0, f"遊戲中場景不重畫（{n0} → {n1}）")
        check(k1 - k0 <= 6, f"遊戲中迴圈在休息：1.5 秒只醒 {k1 - k0} 次（≤ 6）")
        c.close()

        print("6. 減少動態效果：畫完就停")
        c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="en-US",
                          reduced_motion="reduce")
        pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url)
        pg.wait_for_function("typeof renderStage==='function' && typeof G!=='undefined'", timeout=60000)
        pg.evaluate(OPEN, [11, 9])
        pg.wait_for_function("STAGE_VIEW.frames >= 1", timeout=20000)
        time.sleep(0.3)
        n0 = frames(pg); time.sleep(1.5); n1 = frames(pg)
        check(n1 == n0 and n0 >= 1, f"畫了 {n0} 張之後不再重畫（1.5 秒後 {n1}）")
        c.close()

        print("8. 11 種語言")
        c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="en-US")
        pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url)
        pg.wait_for_function("typeof renderStage==='function' && typeof G!=='undefined'", timeout=60000)
        langs = pg.evaluate("Object.keys(L10N)")
        bad = []
        for vw, vh in [(360, 640), (390, 844)]:
            pg.set_viewport_size({"width": vw, "height": vh})
            for lg in langs:
                pg.evaluate("(l) => applyLanguage(l)", lg)
                for prog, sel in [(1, 0), (51, 49)]:
                    pg.evaluate(OPEN, [prog, sel])
                    r = pg.evaluate(PAGES)
                    if r["withView"] != r["without"]:
                        bad.append(f"{lg} {vw}×{vh} 第{sel+1}關 {r['withView']}≠{r['without']}")
        check(len(langs) == 11 and not bad, f"{len(langs)} 種語言 × 2 尺寸 × 2 關 頁數都一樣 {bad[:3]}")
        pg.evaluate("(l) => applyLanguage(l)", "en")

        print("9. 視窗改變大小")
        pg.set_viewport_size({"width": 390, "height": 844}); pg.evaluate(OPEN, [11, 9])
        pg.wait_for_function("STAGE_VIEW.frames > 2", timeout=20000)
        for vw, vh in [(844, 390), (600, 900), (390, 844)]:
            pg.set_viewport_size({"width": vw, "height": vh})
            ok = False
            t = time.time()
            while time.time() - t < 15:
                r = pg.evaluate("""() => { const c = document.querySelector('#stageInfo .stageView canvas');
                  const d = Math.min(devicePixelRatio || 1, 2);
                  return { cw: c.width, ch: c.height, ew: Math.round(c.clientWidth * d), eh: Math.round(c.clientHeight * d) }; }""")
                if r["eh"] < 112 or (r["cw"] == r["ew"] and r["ch"] == r["eh"]):
                    ok = True; break
                time.sleep(0.1)
            check(ok, f"{vw}×{vh}：畫布 {r['cw']}×{r['ch']} 跟顯示尺寸 {r['ew']}×{r['eh']} 一致（或太小不畫）")
        c.close()

        print("10. 小手機（320×568）不留空白帶：改畫矮版，而且角色/旗子/Boss 不被切頭（v0.9.87）")
        c = b.new_context(viewport={"width": 320, "height": 568}, device_scale_factor=2, locale="en-US")
        pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url)
        pg.wait_for_function("typeof renderStage==='function' && typeof G!=='undefined'", timeout=60000)
        for prog, sel in [(1, 0), (51, 4), (51, 49)]:
            pg.evaluate(OPEN, [prog, sel])
            ok = wait_more(pg, frames(pg))
            st = pg.evaluate(STATS)
            check(ok and st["sd"] > 12 and st["h"] / 2 < 56,
                  f"第{sel+1}關：矮版場景有畫（高 {st['h']/2:.0f}px、標準差 {st['sd']:.1f}）")
        clip = pg.evaluate("""() => {
          const keep = [PROGRESS, STAGE_VIEW.frontier]; const bad = [];
          PROGRESS = 51; STAGE_VIEW.frontier = 49;
          for (const h of [30, 40, 55]) {
            const c = document.createElement('canvas'); c.width = 274; c.height = h; const x = c.getContext('2d');
            for (let i = 0; i < LEVELS.length; i++) for (const t of [0, 0.37, 1.9]) {
              x.clearRect(0, 0, 274, h); drawStageView(x, 274, h, i, t);
              const d = x.getImageData(0, 0, 274, 1).data; let m = 0;
              for (let k = 4; k < d.length; k += 4) m = Math.max(m, Math.abs(d[k]-d[0]) + Math.abs(d[k+1]-d[1]) + Math.abs(d[k+2]-d[2]));
              if (m > 24) bad.push(h + 'px 第' + (i+1) + '關 t=' + t + ' 差' + m);
            }
          }
          [PROGRESS, STAGE_VIEW.frontier] = keep; return bad;
        }""")
        check(not clip, f"30/40/55px × 50 關 × 3 時間點：最上面一列只有天空（{len(clip)} 例被切頭 {clip[:3]}）")
        c.close()

        check(not errs, f"沒有 pageerror（{errs[:2]}）")
        b.close()
    httpd.shutdown()

    if fails:
        print(f"\n❌ 失敗 {len(fails)} 項")
        sys.exit(1)
    print("\n✅ 全部通過")


if __name__ == "__main__":
    main()
