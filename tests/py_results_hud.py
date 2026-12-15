"""🏁 結算畫面不再透出戰鬥 HUD —— v0.9.97 新增。

為什麼要有這支測試：
  過關面板上方刻意幾乎透明（.panel.win，為了看得到煙火），但畫布在結算之後仍每幀畫
  戰鬥 HUD，於是「CLEAR!」疊在計時器上、「Seeds +1」疊在關卡名上（v0.9.83 以前就有，
  負責人在 v0.9.96 截圖裡看到）。整套測試沒有任何一支看過「結算面板＋畫布 HUD」同時出現的畫面。

  1. 過關後、面板出現前（1.6 秒煙火期間）：HUD 照常畫（計時器、愛心不會瞬間消失）
  2. 面板出現後：drawHUD() 在畫布上一筆都不畫（攔截所有 canvas 繪圖呼叫計數）
  3. 讀畫素：面板出現後的整張畫布＝把 drawHUD 換成空函式的參考畫面（逐點相同）；
     對照組：面板藏起來時，同一個狀態畫出來跟參考不同（證明比對抓得到 HUD）
  4. 「CLEAR!」標題的範圍內，畫布上沒有 HUD 留下的任何畫素差異（使用者回報的那個症狀）
  5. 暫停／靜音／核彈三顆 DOM 鍵在結算畫面都是隱藏的（drawHUD 開頭的統一判斷仍在跑）
  6. 失敗結算同樣不畫 HUD；按「再玩一次」開新局後 HUD 回來
  7. 小螢幕（iPhone SE）與大字語言（de）同樣成立
  8. 全程沒有 pageerror

用法：python3 tests/py_results_hud.py
"""
import http.server, socketserver, threading, functools, sys
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 9230


class _Server(socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    handler.log_message = lambda *a, **k: None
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


def poll(pg, expr, timeout=30000):
    """輪詢直到條件成立（不用固定毫秒等待，見 AGENTS.md 3-1）。"""
    pg.wait_for_function(expr, timeout=timeout, polling=100)


# 只在一次同步 evaluate 裡呼叫：攔截 drawHUD() 期間的所有畫布繪圖呼叫並計數
HUD_CALLS = """() => {
  const P = CanvasRenderingContext2D.prototype, names = ['fillText','strokeText','fillRect','strokeRect','fill','stroke','drawImage','clearRect','putImageData'];
  const orig = {}; let n = 0;
  for (const k of names) { orig[k] = P[k]; P[k] = function (...a) { n++; return orig[k].apply(this, a); }; }
  try { drawHUD(); } finally { for (const k of names) P[k] = orig[k]; }
  return n;
}"""

# 同一個凍結狀態畫三張：①面板顯示（修正後的實際畫面）②drawHUD 換成空函式（參考）③面板藏起來（對照）
# 回傳整張畫布與「CLEAR!」標題範圍內，①②、③② 各差幾個畫素。整段同步，遊戲迴圈插不進來。
PIXELS = """() => {
  const grab = () => ctx.getImageData(0, 0, cv.width, cv.height).data;
  const diff = (a, b, box) => {
    let n = 0;
    const x0 = box ? Math.max(0, Math.floor(box[0])) : 0, y0 = box ? Math.max(0, Math.floor(box[1])) : 0;
    const x1 = box ? Math.min(cv.width, Math.ceil(box[2])) : cv.width, y1 = box ? Math.min(cv.height, Math.ceil(box[3])) : cv.height;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * cv.width + x) * 4;
      if (a[i] !== b[i] || a[i+1] !== b[i+1] || a[i+2] !== b[i+2]) n++;
    }
    return n;
  };
  G.cam.shake = 0; G.hurt = 0;
  draw(); const shown = grab();
  const real = drawHUD; drawHUD = function () {};
  let ref; try { draw(); ref = grab(); } finally { drawHUD = real; }
  overEl.classList.add('hide');
  let hidden; try { draw(); hidden = grab(); } finally { overEl.classList.remove('hide'); }
  draw();
  const r = document.getElementById('overTitle').getBoundingClientRect(), cr = cv.getBoundingClientRect();
  const sx = cv.width / cr.width, sy = cv.height / cr.height;
  const box = [(r.left - cr.left) * sx, (r.top - cr.top) * sy, (r.right - cr.left) * sx, (r.bottom - cr.top) * sy];
  return {shownVsRef: diff(shown, ref), hiddenVsRef: diff(hidden, ref),
          titleShownVsRef: diff(shown, ref, box), titleHiddenVsRef: diff(hidden, ref, box),
          total: cv.width * cv.height, title: document.getElementById('overTitle').textContent};
}"""

SETUP = """(lv) => {
  META = {}; LV_IDX = lv; start(); G.hasMoved = true; DIAG.touch = 3;
  window.__k = setInterval(() => { if (G.running) { G.P.hearts = G.P.maxHearts;
    if (G.paused) { const c = cardsEl.querySelector('.card'); if (c) c.click(); } } }, 150);
}"""


def run(browser, url, dev_name, lang, check, p):
    dev = dict(p.devices[dev_name])
    dev['locale'] = 'en-US'
    ctx = browser.new_context(**dev)
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(url)
    poll(pg, "typeof G!=='undefined' && typeof overEl!=='undefined' && typeof drawHUD==='function'")
    if lang != 'en':
        pg.evaluate(f"()=>{{ applyLanguage('{lang}'); }}")
    tag = f"[{dev_name} / {lang}]"

    pg.evaluate(SETUP, 9)
    poll(pg, "G.t > 4", 90000)
    # endGame 與計數必須在同一次同步執行裡：分成兩次 evaluate 時，平行滿載下兩次之間可能超過
    # 1.6 秒，面板已經出現（v0.9.97 第一輪就因此紅過）。同步執行中面板的計時器不可能觸發。
    st = pg.evaluate("()=>{ clearInterval(__k); endGame(true); return {over:G.over, hidden:overEl.classList.contains('hide'), calls:(" + HUD_CALLS + ")()}; }")
    check(st['over'] and st['hidden'] and st['calls'] > 20,
          f"{tag} 過關後、面板出現前：HUD 照常畫（{st['calls']} 筆繪圖呼叫；面板隱藏={st['hidden']}）")

    poll(pg, "!overEl.classList.contains('hide')", 15000)
    n = pg.evaluate(HUD_CALLS)
    check(n == 0, f"{tag} 過關面板出現後：drawHUD() 在畫布上 0 筆繪圖呼叫（實際 {n}）")
    px = pg.evaluate(PIXELS)
    check(px['shownVsRef'] == 0, f"{tag} 整張畫布＝不畫 HUD 的參考畫面（差 {px['shownVsRef']} 個畫素）")
    check(px['hiddenVsRef'] > 500,
          f"{tag} 對照組：同狀態把面板藏起來就會畫 HUD（差 {px['hiddenVsRef']} 個畫素）——比對抓得到 HUD")
    check(px['titleShownVsRef'] == 0 and px['titleHiddenVsRef'] > 50,
          f"{tag} 「{px['title']}」標題範圍內：修正後 HUD 殘留 {px['titleShownVsRef']} 點；對照組有 {px['titleHiddenVsRef']} 點（計時器原本就在這裡）")
    btn = pg.evaluate("""()=>({pause:document.getElementById('btnPause').classList.contains('hide'),
        mute:document.getElementById('playMute').classList.contains('hide'), nuke:nukeBtnEl.classList.contains('hide')})""")
    check(all(btn.values()), f"{tag} 暫停／靜音／核彈鍵在結算畫面都隱藏（{btn}）")

    # 失敗結算
    pg.evaluate("()=>{ document.getElementById('btnAgain').click(); }")
    poll(pg, "G.running && !G.over && overEl.classList.contains('hide')", 15000)
    n = pg.evaluate(HUD_CALLS)
    check(n > 20, f"{tag} 按「再玩一次」開新局後 HUD 回來（{n} 筆繪圖呼叫）")
    pg.evaluate("()=>{ endGame(false); }")
    poll(pg, "!overEl.classList.contains('hide')", 15000)
    n = pg.evaluate(HUD_CALLS)
    check(n == 0, f"{tag} 失敗結算面板出現後：drawHUD() 0 筆繪圖呼叫（實際 {n}）")
    check(not errors, f"{tag} 沒有 pageerror（{errors[:2]}）")
    ctx.close()


def main():
    httpd, port = serve()
    url = f"http://127.0.0.1:{port}/index.html"
    fails = []

    def check(ok, msg):
        print(("  ✅ " if ok else "  ❌ ") + msg)
        if not ok:
            fails.append(msg)

    with sync_playwright() as p:
        browser = p.chromium.launch(channel=BROWSER_CHANNEL)
        for dev_name, lang in (('Pixel 7', 'en'), ('iPhone SE', 'de')):
            run(browser, url, dev_name, lang, check, p)
        browser.close()
    httpd.shutdown()

    print()
    if fails:
        print(f"❌ {len(fails)} 項失敗")
        for f in fails:
            print("   - " + f)
        sys.exit(1)
    print("✅ 全部通過")


if __name__ == '__main__':
    main()
