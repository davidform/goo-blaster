"""🔊 第一次點擊就要有聲音 —— v0.9.94 新增。

真機回報（Pixel，Android Chrome）：剛打開網頁沒聲音，要點底部導覽換頁才出聲。
推論的根因（雲端無頭瀏覽器重現不了，要靠真機確認）：瀏覽器只把「手指放開」（touchend / 觸控的 pointerup）、
click、keydown 算成使用者手勢；touchstart 與觸控的 pointerdown 不算。遊戲原本只在 touchstart / pointerdown
解鎖音訊，所以第一下點擊時 AudioContext.resume() 被擋，要第二下才會成功。

這支測試用「模擬瀏覽器規則」的方式驗證：把 AudioContext.prototype.resume 換成
「只有在規格列的手勢事件（keydown、mousedown、滑鼠 pointerdown、觸控 pointerup、touchend）之後才放行」，然後送一次完整點擊。
  1. 觸控：只送 touchstart → 還不能放行（前提成立）；送完 touchend → 音訊被成功 resume、首頁音樂啟動
  2. 滑鼠：mousedown+click → 成功
  3. 鍵盤：keydown → 成功
  4. 已經 running 之後再點很多下：不會重啟音樂（主題不變、generation 不變）
  5. 遊戲進行中點擊：不會把首頁音樂蓋上去
⚠ 用 v0.9.93 對照：觸控與鍵盤會紅（舊版只在 touchstart/pointerdown 解鎖；滑鼠在舊版本來就會過，因為滑鼠的 pointerdown 算手勢）。

用法：python3 tests/py_audio_unlock.py
"""
import http.server, socketserver, threading, functools, sys
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 9170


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



INIT = """(()=>{
  window.__sticky=false; window.__resumeOk=0; window.__resumeBlocked=0;
  // HTML 規格的「會產生使用者手勢」事件：keydown、mousedown、pointerdown(滑鼠)、pointerup(非滑鼠)、touchend。
  const allow=e=>{ const t=e.type, m=e.pointerType==='mouse';
    if(t==='keydown'||t==='mousedown'||t==='touchend'||(t==='pointerdown'&&m)||(t==='pointerup'&&!m)) window.__sticky=true; };
  for(const t of ['touchend','pointerup','pointerdown','keydown','mousedown']) window.addEventListener(t,allow,true);
  const P=(window.AudioContext||window.webkitAudioContext).prototype, real=P.resume;
  // 無頭瀏覽器裡 AudioContext 一建立就是 running，模擬不出真機的 suspended——所以 state 也一併模擬：
  // 被瀏覽器規則放行的 resume() 之前一律回報 suspended。
  window.__running=false;
  Object.defineProperty(P,'state',{configurable:true,get(){ return window.__running?'running':'suspended'; }});
  // 真的 Chrome 在沒有手勢時 resume() 不會 reject，而是一直等著——所以回傳一個不會結束的 promise。
  P.resume=function(){ if(!window.__sticky){ window.__resumeBlocked++; return new Promise(()=>{}); }
    window.__resumeOk++; window.__running=true; return real.call(this); };
})()"""


def main():
    fails = []

    def check(ok, msg):
        print(("  ✅ " if ok else "  ❌ ") + msg)
        if not ok:
            fails.append(msg)

    httpd, port = serve()
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(**({"channel": BROWSER_CHANNEL} if BROWSER_CHANNEL else {}),
                              args=["--autoplay-policy=user-gesture-required"])

        def page():
            c = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            pg = c.new_page(); pg.add_init_script(INIT)
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(f"http://127.0.0.1:{port}/index.html")
            pg.wait_for_function("typeof SFX!=='undefined' && typeof setHubPage==='function'", timeout=60000)
            return c, pg

        # 點的是首頁標題「GOO BLASTER」（H1，本身沒有任何點擊功能）——真機回報的情境是「隨便點一下」。
        # ⚠ 不要點地圖上的地點：那些按鈕的 onclick 自己會呼叫 SFX.unlock()，舊版也會過，測不出差別。
        FIRE = """(kind)=>{ const el=document.elementFromPoint(60,14);
          const o={bubbles:true,cancelable:true,composed:true};
          if(kind==='touchstart'){ el.dispatchEvent(new PointerEvent('pointerdown',{...o,pointerType:'touch'})); el.dispatchEvent(new TouchEvent('touchstart',o)); }
          if(kind==='touchend'){ el.dispatchEvent(new PointerEvent('pointerup',{...o,pointerType:'touch'})); el.dispatchEvent(new TouchEvent('touchend',o)); el.dispatchEvent(new MouseEvent('click',o)); }
          if(kind==='mouse'){ el.dispatchEvent(new PointerEvent('pointerdown',{...o,pointerType:'mouse'})); el.dispatchEvent(new MouseEvent('mousedown',o));
                              el.dispatchEvent(new PointerEvent('pointerup',{...o,pointerType:'mouse'})); el.dispatchEvent(new MouseEvent('click',o)); }
          if(kind==='key'){ document.dispatchEvent(new KeyboardEvent('keydown',{...o,key:'x'})); }
        }"""
        print("1. 觸控：第一下完整點擊就有聲音")
        c, pg = page()
        print("   ", pg.evaluate("BUILD"))
        pg.evaluate(FIRE, "touchstart")
        a = pg.evaluate("({ok:__resumeOk, blocked:__resumeBlocked})")
        check(pg.evaluate("document.elementFromPoint(60,14).tagName") == "H1", "點擊目標是沒有功能的標題（不會自己解鎖音訊）")
        check(a["ok"] == 0, f"只有 touchstart 時瀏覽器規則還不放行（前提成立；被擋 {a['blocked']} 次、成功 {a['ok']} 次）")
        pg.evaluate(FIRE, "touchend")
        pg.wait_for_timeout(50)
        a = pg.evaluate("({ok:__resumeOk})")
        check(a["ok"] >= 1, f"手指放開後同一次點擊就成功 resume（{a['ok']} 次）")
        c.close()

        print("2. 滑鼠 / 3. 鍵盤")
        for kind in ("mouse", "key"):
            c, pg = page()
            pg.evaluate(FIRE, kind); pg.wait_for_timeout(50)
            check(pg.evaluate("__resumeOk") >= 1, f"{kind}：第一下就成功 resume")
            c.close()

        print("4. 已經有聲音後多點幾下不會重啟音樂")
        c, pg = page()
        pg.evaluate(FIRE, "touchstart"); pg.evaluate(FIRE, "touchend")
        st0 = pg.evaluate("SFX.musicDebug ? JSON.stringify(SFX.musicDebug()) : null")
        for _ in range(5):
            pg.evaluate(FIRE, "touchstart"); pg.evaluate(FIRE, "touchend")
        st1 = pg.evaluate("SFX.musicDebug ? JSON.stringify(SFX.musicDebug()) : null")
        check(st0 == st1, f"音樂狀態不變（{'有 musicDebug' if st0 else '無 musicDebug，改驗無錯誤'}）")
        print("5. 遊戲中點擊不會播首頁音樂")
        pg.evaluate("setHubPage('adventure'); META={}; LV_IDX=0; start();")
        pg.wait_for_function("G&&G.running", timeout=60000)
        called = pg.evaluate("""()=>{ let n=0; const o=SFX.musicScene; SFX.musicScene=function(){n++;return o.apply(this,arguments)};
            const el=document.getElementById('cv'); const opt={bubbles:true};
            el.dispatchEvent(new TouchEvent('touchend',opt)); el.dispatchEvent(new MouseEvent('click',opt));
            document.dispatchEvent(new KeyboardEvent('keydown',{key:'x'}));
            SFX.musicScene=o; return n; }""")
        check(called == 0, f"遊戲進行中 touchend/click/keydown 沒有呼叫首頁音樂（{called} 次）")
        c.close()

        check(not errs, f"沒有 pageerror（{errs[:2]}）")
        b.close()
    httpd.shutdown()
    if fails:
        print(f"\n❌ 失敗 {len(fails)} 項"); sys.exit(1)
    print("\n✅ 全部通過")


if __name__ == "__main__":
    main()
