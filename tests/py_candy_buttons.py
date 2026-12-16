#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""🍬 糖果感按鈕 —— v0.9.86 新增（第 50 支）。

為什麼要有這支測試：
  v0.9.86 的按鈕外觀全部寫在樣式表最後一段，靠「同樣的選擇器、後寫的贏」蓋過前面的扁平版。
  這種做法最怕的是**之後某一版在更後面又寫一條 `.btn{box-shadow:…}`**，糖果感就無聲消失；
  或某個畫面用權重更高的選擇器（例如 `#btnSound[aria-pressed=true]`）蓋回扁平版——
  v0.9.86 第一版就漏了設定頁的「音效」按鈕，截圖才看到。所以這支測試讀的是**瀏覽器算出來的樣式**，
  不是原始碼。

  1. 各種按鈕（開始遊戲／一般／small／danger／音效開關／結算畫面／暫停與音樂／商店購買／
     導覽列目前頁）都有「≥ 3px 的實心底邊」和「頂部 inset 光澤」
  2. 按下去：按鈕往下陷 ≥ 3px、底邊縮到 ≤ 1px；放開（手指移開不觸發點擊）之後回到原位
  3. 停用的按鈕：沒有立體效果、按下不會陷
  4. 減少動態效果：按鈕沒有過場動畫（transition 0s）
  5. 立體效果只用 box-shadow／transform：按鈕的版面尺寸（offsetHeight）跟拿掉這段樣式時一樣

用法：python3 tests/py_candy_buttons.py
"""
import http.server, socketserver, threading, functools, sys, time, re
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 9020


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


# 解析 computed box-shadow：回傳 (最大實心底邊 px, 有沒有頂部 inset 光澤)
SHADOW = """
(sel) => {
  const e = document.querySelector(sel);
  if (!e) return null;
  const r = e.getBoundingClientRect();
  if (!r.height) return { hidden: true };
  const bs = getComputedStyle(e).boxShadow;
  // 逗號切分要避開 rgba(...) 裡的逗號
  const parts = bs === 'none' ? [] : bs.split(/,(?![^(]*\\))/).map(s => s.trim());
  let edge = 0, gloss = false;
  for (const p of parts) {
    const nums = (p.replace(/rgba?\\([^)]*\\)/g, '').match(/-?[\\d.]+px/g) || []).map(parseFloat);
    const inset = /inset/.test(p);
    const [x, y, blur] = nums;
    if (!inset && x === 0 && blur === 0 && y > edge) edge = y;
    if (inset && y > 0) gloss = true;
  }
  return { edge, gloss, y: r.y, h: e.offsetHeight, tr: getComputedStyle(e).transitionDuration };
}
"""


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
        c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="en-US")
        pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url)
        pg.wait_for_function("typeof renderStage==='function' && typeof G!=='undefined'", timeout=60000)
        print(f"版本 {pg.evaluate('BUILD')}")

        def has_candy(sel, name, min_edge=3):
            r = pg.evaluate(SHADOW, sel)
            ok = bool(r) and not r.get("hidden") and r["edge"] >= min_edge and r["gloss"]
            check(ok, f"{name}：底邊 {r and r.get('edge')}px、光澤 {r and r.get('gloss')}")
            return r

        print("1. 各種按鈕都有糖果感")
        pg.evaluate("PROGRESS = 4; SEL_IDX = 3; setHubPage('adventure'); renderStage();")
        pg.wait_for_function("document.getElementById('btnPlay').getBoundingClientRect().height > 0", timeout=20000)
        play0 = has_candy("#btnPlay", "開始遊戲", 5)
        # v0.9.100（B 果凍群島）：糖果感從「目前頁的圖示」移到「目前頁整顆按鈕」，量按鈕本身
        has_candy("#hubNav button[aria-current=page]", "導覽列目前頁")

        pg.evaluate("setHubPage('settings')")
        pg.wait_for_function("document.getElementById('btnLang').getBoundingClientRect().height > 0", timeout=20000)
        has_candy("#btnLang", "設定頁 small 按鈕")
        has_candy("#btnSound", "設定頁 音效開關（權重較高的選擇器）")
        has_candy("#btnReset", "設定頁 danger 按鈕")

        pg.evaluate("COINS = 999; setHubPage('upgrades')")
        pg.wait_for_function("document.querySelector('.mbuy') && document.querySelector('.mbuy').getBoundingClientRect().height > 0", timeout=20000)
        pg.evaluate("""() => { const m = [...document.querySelectorAll('.mbuy')].find(e => !e.disabled && !e.classList.contains('maxed'));
                       if (m) m.id = '__mbuy'; }""")
        if pg.evaluate("!!document.getElementById('__mbuy')"):
            has_candy("#__mbuy", "商店購買")
        else:
            check(True, "商店購買：目前沒有可買的項目（略過）")

        pg.evaluate("LV_IDX = 0; start(); G.hasMoved = true; DIAG.touch = 3;")
        pg.wait_for_function("document.getElementById('btnPause').getBoundingClientRect().height > 0", timeout=20000)
        has_candy("#btnPause", "遊戲中 暫停")
        has_candy("#playMute", "遊戲中 音樂")

        pg.evaluate("endGame(true)")
        pg.wait_for_function("""() => { const o = getComputedStyle(document.getElementById('over'));
            return o.display !== 'none' && +o.opacity >= .99 && document.getElementById('btnAgain').getBoundingClientRect().height > 0; }""",
            timeout=30000)
        has_candy("#btnAgain", "結算 再玩一次")
        has_candy("#btnMenu", "結算 回主畫面（small）")

        print("2. 按下去會陷、放開會回來")
        pg.evaluate("showMenu(); setHubPage('adventure'); renderStage();")
        pg.wait_for_function("document.getElementById('btnPlay').getBoundingClientRect().height > 0", timeout=20000)
        bb = pg.locator("#btnPlay").bounding_box()
        y0 = pg.evaluate(SHADOW, "#btnPlay")["y"]
        pg.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2)
        pg.mouse.down()
        down = None
        t = time.time()
        while time.time() - t < 5:
            down = pg.evaluate(SHADOW, "#btnPlay")
            if down["y"] - y0 >= 3 and down["edge"] <= 1:
                break
            time.sleep(0.05)
        check(down["y"] - y0 >= 3, f"按住時往下陷 {down['y'] - y0:.1f}px（≥ 3）")
        check(down["edge"] <= 1, f"按住時底邊縮到 {down['edge']}px（≤ 1）")
        pg.mouse.move(5, 5); pg.mouse.up()            # 手指移開再放開：不觸發點擊、不開始遊戲
        back = None
        t = time.time()
        while time.time() - t < 5:
            back = pg.evaluate(SHADOW, "#btnPlay")
            if abs(back["y"] - y0) < 0.5 and back["edge"] >= 5:
                break
            time.sleep(0.05)
        check(abs(back["y"] - y0) < 0.5 and back["edge"] >= 5, f"放開後回到原位（差 {back['y'] - y0:.2f}px、底邊 {back['edge']}px）")
        check(not pg.evaluate("G.running"), "手指移開再放開不會開始遊戲")

        print("3. 停用的按鈕維持扁平")
        pg.evaluate("""() => { const d = document.createElement('button'); d.className = 'btn small'; d.id = '__dis';
                       d.disabled = true; d.textContent = 'x'; document.getElementById('menu').append(d); }""")
        r = pg.evaluate(SHADOW, "#__dis")
        check(r["edge"] == 0 and not r["gloss"], f"停用：底邊 {r['edge']}px、光澤 {r['gloss']}")
        bb = pg.locator("#__dis").bounding_box()
        y0 = r["y"]
        pg.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2); pg.mouse.down()
        time.sleep(0.3)
        r2 = pg.evaluate(SHADOW, "#__dis")
        pg.mouse.move(5, 5); pg.mouse.up()
        check(abs(r2["y"] - y0) < 0.5, f"停用的按鈕按下不會陷（{r2['y'] - y0:.1f}px）")

        print("5. 版面尺寸不變（立體效果只用 box-shadow／transform）")
        sizes = pg.evaluate("""() => [...document.querySelectorAll('.btn')].filter(e => e.offsetHeight)
                                 .map(e => e.id + ':' + e.offsetWidth + 'x' + e.offsetHeight)""")
        pg.evaluate("""() => { const st = [...document.querySelectorAll('style')].pop();
                       st.textContent = st.textContent.replace(/\\/\\* v0\\.9\\.86：糖果感按鈕[\\s\\S]*$/, ''); }""")
        sizes2 = pg.evaluate("""() => [...document.querySelectorAll('.btn')].filter(e => e.offsetHeight)
                                  .map(e => e.id + ':' + e.offsetWidth + 'x' + e.offsetHeight)""")
        r = pg.evaluate(SHADOW, "#btnPlay")
        check(r["edge"] < 5, f"（工具自檢）拿掉這段樣式之後確實回到扁平版：底邊 {r['edge']}px")
        check(sizes == sizes2 and len(sizes) >= 2, f"{len(sizes)} 顆按鈕的尺寸跟拿掉這段樣式時一樣")
        c.close()

        print("4. 減少動態效果")
        c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="en-US",
                          reduced_motion="reduce")
        pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url)
        pg.wait_for_function("typeof renderStage==='function' && typeof G!=='undefined'", timeout=60000)
        pg.evaluate("setHubPage('adventure'); renderStage();")
        pg.wait_for_function("document.getElementById('btnPlay').getBoundingClientRect().height > 0", timeout=20000)
        r = pg.evaluate(SHADOW, "#btnPlay")
        check(all(float(x.strip().rstrip('s')) == 0 for x in r["tr"].split(",")), f"沒有過場動畫（transition {r['tr']}）")
        check(r["edge"] >= 5, f"立體外觀仍在（底邊 {r['edge']}px）")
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
