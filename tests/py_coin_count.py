"""🍬 結算畫面糖果幣數字跳動 —— v0.9.92 新增。

為什麼要有這支測試：
  v0.9.92 讓結算畫面的「+N 糖果幣」從 0 數到 N、總數同步往上加，數完彈一下。
  數字動畫最容易出的錯都是「數錯」：第一版第一幀顯示「+-7」（rAF 時間戳早於起點）；
  夾成 0 之後又變成卡在 +0 再一口氣跳到終點。這支測試用 MutationObserver 記下**每一次**
  文字變化，不靠抽樣時機。

  1. 一路記下來的數字：從 0 開始、只增不減、沒有負數、最後一個正好是這一局賺的數字；
     總數同步（總數 − 本局 = 開局前的存款），中間至少有 3 個不同的值（真的在「數」）
  2. 最後停下來的文字跟上一版完全一樣（T('coinGain')／T('coinTotal')），數完加上 coinPop
  3. 數數期間整行不左右晃（鎖了 min-width）
  4. 存檔不受動畫影響：endGame 一呼叫 COINS 就已經是最終值
  5. 邊角：賺 0 幣不動畫；減少動態效果直接顯示終點且不彈；動畫中按重來不丟錯；日文終點文字正確

  ⚠ 已知抓不到的：「用 rAF 時間戳再夾成 0」那一版的卡住再跳，只在某些時序下出現（手動取樣看過一次，
    這支測試的突變版剛好沒重現）。程式裡的修法是改用 performance.now()，不靠這支測試把關。

用法：python3 tests/py_coin_count.py
"""
import http.server, socketserver, threading, functools, sys
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 9110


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



END = """(o) => { COINS = o.before; META = {}; LV_IDX = 2; start(); G.paused = false; G.kills = o.kills; G.t = o.t;
  window.__log = []; window.__left = [];
  const obs = new MutationObserver(() => { if (document.getElementById('over').classList.contains('hide')) return;   // 只記玩家看得到的（隱藏時寫入的是終點文字，用來量寬度）
    const b = document.querySelector('#overSub .coingain'); if (!b) return;
    const n = b.querySelector('.cgN'), t = b.querySelector('.tot'); if (!n || !t) return;
    window.__log.push([n.textContent, t.textContent, b.classList.contains('coinPop')]);
    if (!b.classList.contains('coinPop')) window.__left.push(Math.round(b.getBoundingClientRect().left * 10) / 10); });
  obs.observe(document.getElementById('overSub'), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  window.__obs = obs; endGame(o.win); return COINS; }"""

DONE = "() => !document.getElementById('over').classList.contains('hide') && (window.__log.some(x => x[2]) || window.__done)"


def num(s):
    import re
    m = re.search(r"-?\d+", s)
    return int(m.group()) if m else None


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
        pg.wait_for_function("typeof start==='function' && typeof coinCountUp==='function'", timeout=60000)
        print(f"版本 {pg.evaluate('BUILD')}")

        print("1～3. 過關：一路數上去")
        after = pg.evaluate(END, {"before": 120, "kills": 88, "t": 60, "win": True})
        earned = after - 120
        print(f"  （這一局賺 {earned}，存款 120 → {after}）")
        try:
            pg.wait_for_function(DONE, timeout=30000)
        except Exception:
            check(False, "畫面顯示之後沒看到數數結束（可能在結算畫面出現之前就已經數完了——玩家看不到）")
        log = pg.evaluate("window.__log") or [["", "", False]]; lefts = pg.evaluate("window.__left")
        exp = pg.evaluate("(o) => [T('coinGain', o.e), T('coinTotal', o.a)]", {"e": earned, "a": after})
        gains = [num(x[0]) for x in log]; tots = [num(x[1]) for x in log]
        check(earned > 0 and gains and gains[0] == 0, f"從 0 開始（第一個值 {gains[:1]}）")
        check(all(g is not None and g >= 0 for g in gains), f"沒有負數（最小 {min(gains) if gains else None}）")
        check(all(a <= b2 for a, b2 in zip(gains, gains[1:])), "只增不減")
        # ⚠ 「中間有幾個值」取決於幀率：全套平行跑時瀏覽器可能 1 秒以上沒畫一幀，0 直接跳 125（實測）。
        #   這是時間制動畫的正確行為，不能當硬門檻（AGENTS.md 第 3 節第 6 條）→ 改用假時鐘逐幀驗證（下一項）。
        r = pg.evaluate("""(o) => { const box = document.querySelector('#overSub .coingain'), n = box.querySelector('.cgN');
          const q = [], oRAF = window.requestAnimationFrame, oNow = performance.now; let fake = oNow.call(performance);
          window.requestAnimationFrame = f => { q.push(f); return 0; }; performance.now = () => fake;
          const vals = [];
          try { n.textContent = T('coinGain', o.e); coinCountUp(o.e, o.a, 0);
            for (let i = 0; i < 90; i++) { fake += 1000 / 60; const fs = q.splice(0); for (const f of fs) f(fake);
              const m = n.textContent.match(/-?\\d+/); vals.push(m ? +m[0] : null); }
          } finally { window.requestAnimationFrame = oRAF; performance.now = oNow; }
          return vals; }""", {"e": earned, "a": after})
        steps = [v for i, v in enumerate(r) if i == 0 or v != r[i - 1]]
        done_at = r.index(earned) if earned in r else -1
        check(len(set(r)) >= 15 and all(a <= b2 for a, b2 in zip(r, r[1:])),
              f"假時鐘 60fps：一路數上去有 {len(set(r))} 個不同的值（≥ 15）、只增不減（{steps[:6]}…）")
        check(30 <= done_at <= 45, f"假時鐘：第 {done_at} 幀數到終點（0.65 秒 ≈ 39 幀）")
        check(all(t - g == 120 for g, t in zip(gains, tots)), "總數同步：每一幀 總數 − 本局 = 120")
        check(log[-1][0] == exp[0] and log[-1][1] == exp[1], f"終點文字跟上一版一樣：{log[-1][0]!r} {log[-1][1]!r}")
        check(log[-1][2], "數完加上 coinPop")
        check(len(set(lefts)) <= 1, f"數數期間整行不晃（left 值 {sorted(set(lefts))}）")

        print("4. 存檔不受動畫影響")
        check(after == pg.evaluate("Math.round(COINS)") and after > 120, f"endGame 一呼叫 COINS 就是最終值（{after}）")

        print("5. 邊角")
        pg.evaluate("window.__obs.disconnect()")
        a0 = pg.evaluate(END, {"before": 50, "kills": 0, "t": 0.1, "win": False})
        pg.wait_for_function("!document.getElementById('over').classList.contains('hide')", timeout=30000)
        pg.wait_for_timeout(900)
        r = pg.evaluate("[document.querySelector('#overSub .cgN').textContent, document.querySelector('#overSub .coingain').classList.contains('coinPop'), COIN_ANIM]")
        if a0 == 50:
            check(not r[1] and r[2] == 0 and num(r[0]) == 0, f"賺 0 幣：不動畫、不彈（{r}）")
        else:
            print(f"  （這一局仍賺了 {a0 - 50} 幣，0 幣情境改用直接呼叫）")
            r = pg.evaluate("""() => { const n = document.querySelector('#overSub .cgN'); n.textContent = T('coinGain', 0);
              coinCountUp(0, COINS); return [n.textContent, document.querySelector('#overSub .coingain').classList.contains('coinPop'), COIN_ANIM]; }""")
            check(not r[1] and r[2] == 0 and num(r[0]) == 0, f"賺 0 幣：不動畫、不彈（{r}）")
        pg.evaluate("window.__obs.disconnect()")

        # 動畫中按重來
        pg.evaluate(END, {"before": 10, "kills": 60, "t": 50, "win": True})
        pg.wait_for_function("!document.getElementById('over').classList.contains('hide')", timeout=30000)
        pg.evaluate("window.__obs.disconnect(); META = {}; LV_IDX = 1; start();")
        pg.wait_for_timeout(800)
        check(not errs, f"數到一半按重來不丟錯（{errs[:1]}）")
        pg.close()

        c = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{port}/index.html")
        pg.wait_for_function("typeof coinCountUp==='function'", timeout=60000)
        after = pg.evaluate(END, {"before": 120, "kills": 88, "t": 60, "win": True})
        pg.wait_for_function("!document.getElementById('over').classList.contains('hide')", timeout=30000)
        pg.wait_for_timeout(900)
        r = pg.evaluate("(a) => [document.querySelector('#overSub .cgN').textContent === T('coinGain', a - 120), document.querySelector('#overSub .coingain').classList.contains('coinPop'), window.__log.length]", after)
        check(r[0] and not r[1], f"減少動態效果：直接顯示終點、不彈（{r}）")
        c.close()

        pg = b.new_page(viewport={"width": 360, "height": 640})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{port}/index.html")
        pg.wait_for_function("typeof coinCountUp==='function'", timeout=60000)
        pg.evaluate("applyLanguage('ja')")
        after = pg.evaluate(END, {"before": 7, "kills": 40, "t": 40, "win": True})
        pg.wait_for_function(DONE, timeout=30000)
        r = pg.evaluate("(a) => { const b = document.querySelector('#overSub .coingain'); return [b.querySelector('.cgN').textContent === T('coinGain', a - 7), b.scrollWidth <= b.clientWidth + 1, b.querySelector('.cgN').textContent]; }", after)
        check(r[0] and r[1], f"日文：終點文字正確、沒有超出（{r}）")

        check(not errs, f"沒有 pageerror（{errs[:2]}）")
        b.close()
    httpd.shutdown()
    if fails:
        print(f"\n❌ 失敗 {len(fails)} 項"); sys.exit(1)
    print("\n✅ 全部通過")


if __name__ == "__main__":
    main()
