"""🧭 底部導覽標籤不在單字中間硬切 —— v0.9.93 新增。

為什麼要有這支測試：
  導覽按鈕原本設了 overflow-wrap:anywhere，長字會在任意字母中間被切斷、沒有連字號
  （實測 14 處：en「Adventure」在 320 寬、de「Abenteuer/Verbessern」、it「Potenziamenti」、
  ru「Приключение/Улучшения/Настройки」…）。v0.9.93：
    ① fitNavLabels() 先試著縮字（≥ 9.5px）放進一行
    ② 縮了也放不下，才在軟連字號（U+00AD，i18n/build_v0993.py）處換行並顯示「-」

  ⚠ 量測方法：不逐字比對「每個字在第幾行」——Chrome 對軟連字號後面那個字的位置回報不準
    （實測 Potenzia-menti 的 m 被報在第一行，截圖其實在第二行）。改驗證「保證正確」的條件：
    計算後的 overflow-wrap／word-break 是 normal（瀏覽器只能在空白或軟連字號處換行）、
    文字不超出按鈕、最多兩行、字級 ≥ 9.5px。

  1. 11 種語言 × 320／360／390／820 寬：上述條件全部成立
  2. 能縮進一行的就不換行（換成兩行的，必須是縮到 9.5px 也放不下）
  3. 沒有被縮字的標籤維持原本 11px（不會因為次像素誤差被縮）
  4. 軟連字號只出現在導覽 key（不會漏到其他字串、畫到 canvas 上變成怪字）；去掉後與原文一致
  5. 視窗改變大小會重算；遊戲中（導覽列隱藏）切語言，回到主畫面時會重算

用法：python3 tests/py_nav_labels.py
"""
import http.server, socketserver, threading, functools, sys
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 9140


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



MEAS = """() => [...document.querySelectorAll('#hubNav .navLabel')].map(l => {
  const bt = l.parentElement, cs = getComputedStyle(bt), ls = getComputedStyle(l);
  const avail = bt.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const r = document.createRange(); r.selectNodeContents(l); const rr = r.getBoundingClientRect();
  const lines = Math.round(rr.height / parseFloat(ls.lineHeight || 14));
  // 9.5px 時一行要多寬：用離屏複製量，不動到畫面
  const c = l.cloneNode(true); c.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-size:9.5px;display:inline';
  bt.appendChild(c); const w95 = c.getBoundingClientRect().width; c.remove();
  return { id: bt.id, txt: l.textContent.replace(/\u00ad/g, ''), ow: ls.overflowWrap, wb: ls.wordBreak, fs: parseFloat(ls.fontSize),
           tw: rr.width, avail, lines, w95, inline: l.style.fontSize };
})"""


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
        bad1, bad2, bad3, n, wrapped, shrunk = [], [], [], 0, [], []
        for vw, vh in [(320, 568), (360, 640), (390, 844), (820, 1180)]:
            pg = b.new_page(viewport={"width": vw, "height": vh})
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(f"http://127.0.0.1:{port}/index.html")
            pg.wait_for_function("typeof fitNavLabels==='function' && typeof applyLanguage==='function'", timeout=60000)
            if vw == 320:
                print(f"版本 {pg.evaluate('BUILD')}")
            for lang in pg.evaluate("Object.keys(L10N)"):
                pg.evaluate("(l) => { applyLanguage(l); setHubPage('adventure'); }", lang)
                for m in pg.evaluate(MEAS):
                    n += 1
                    tag = (vw, lang, m["txt"])
                    if m["ow"] != "normal" or m["wb"] != "normal" or m["tw"] > m["avail"] + 1 or m["lines"] > 2 or m["fs"] < 9.5:
                        bad1.append(tag + (m["ow"], round(m["tw"], 1), round(m["avail"], 1), m["lines"], m["fs"]))
                    if m["lines"] >= 2:
                        wrapped.append(tag)
                        if m["w95"] < m["avail"] * 0.97:  # 邊界 3%：fitNavLabels 自己留了 2% 餘裕
                            bad2.append(tag + (round(m["w95"], 1), round(m["avail"], 1)))
                    if m["inline"]:
                        shrunk.append(tag)
                        if m["w95"] * 11 / 9.5 < m["avail"] * 0.97:
                            bad3.append(tag + (round(m["w95"] * 11 / 9.5, 1), round(m["avail"], 1)))
            pg.close()

        print("1. 不硬切、不超出、最多兩行、字級 ≥ 9.5px")
        check(not bad1, f"{n} 個標籤（11 語言 × 4 尺寸 × 5 顆）全部成立 {bad1[:3]}")
        print("2. 能縮進一行的就不換行")
        check(not bad2, f"換行的 {len(wrapped)} 個都是 9.5px 也放不下的 {bad2[:3]}（例：{wrapped[:2]}）")
        print("3. 放得下就維持 11px")
        check(not bad3, f"被縮字的 {len(shrunk)} 個都是 11px 放不下的 {bad3[:3]}")

        pg = b.new_page(viewport={"width": 320, "height": 568})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{port}/index.html")
        pg.wait_for_function("typeof fitNavLabels==='function'", timeout=60000)
        print("4. 軟連字號只在導覽 key")
        r = pg.evaluate("""() => { const out = []; for (const [c, d] of Object.entries(L10N)) for (const [k, v] of Object.entries(d))
            if (String(v).includes('\u00ad') && !/^nav[A-Z]/.test(k)) out.push(c + '.' + k); return out; }""")
        check(not r, f"其他 key 沒有軟連字號（{r[:3]}）")

        print("5. 重算時機")
        # 用「縮字」的那一顆驗：換行的那顆不重算也會自己折回去，抓不到漏掉的 resize 掛勾
        RW = "(()=>{const l=document.querySelector('#navAdventure .navLabel');const r=document.createRange();r.selectNodeContents(l);return [r.getBoundingClientRect().height, l.style.fontSize]})()"
        pg.set_viewport_size({"width": 820, "height": 1180})
        pg.evaluate("applyLanguage('en'); setHubPage('adventure')")
        big = pg.evaluate(RW)
        pg.set_viewport_size({"width": 320, "height": 568})
        try:
            pg.wait_for_function(RW + "[1] !== ''", timeout=10000)
        except Exception:
            pass
        small = pg.evaluate(RW)
        pg.set_viewport_size({"width": 820, "height": 1180})
        try:
            pg.wait_for_function(RW + "[1] === ''", timeout=10000)
        except Exception:
            pass
        back = pg.evaluate(RW)
        check(big[1] == "" and small[1] != "" and small[0] < 20 and back[1] == "",
              f"en「Adventure」820 → 320 縮成一行 → 820 回 11px（{big} → {small} → {back}）")
        pg.set_viewport_size({"width": 320, "height": 568})
        pg.evaluate("applyLanguage('en'); setHubPage('adventure'); META = {}; LV_IDX = 0; start();")
        hidden = pg.evaluate("document.getElementById('hubNav').classList.contains('hide')")
        pg.evaluate("applyLanguage('ru')")
        pg.evaluate("G.running = false; showMenu && showMenu(); setHubPage('adventure')")
        m = {x["id"]: x for x in pg.evaluate(MEAS)}
        check(hidden and m["navAdventure"]["ow"] == "normal" and m["navAdventure"]["tw"] <= m["navAdventure"]["avail"] + 1,
              f"遊戲中切成俄文，回主畫面後重算（導覽列原本隱藏 {hidden}；{m['navAdventure']['txt']} 寬 {m['navAdventure']['tw']:.1f} ≤ {m['navAdventure']['avail']:.1f}）")

        check(not errs, f"沒有 pageerror（{errs[:2]}）")
        b.close()
    httpd.shutdown()
    if fails:
        print(f"\n❌ 失敗 {len(fails)} 項"); sys.exit(1)
    print("\n✅ 全部通過")


if __name__ == "__main__":
    main()
