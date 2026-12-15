"""📈 FPS／卡頓監視器 —— v0.9.96 新增。

為什麼要有這支測試：
  負責人在 Pixel 真機回報「有點卡」，但我們從來沒有真機的幀時間資料。v0.9.96 在既有的
  隱藏診斷模式（主畫面連點版本號 5 下）加上一塊 FPS 面板，讓負責人玩到卡的那一刻截圖。
  這支測試釘住三個承諾：
    A. 一般玩家看不到、也不受影響（預設關閉、不攔截點擊、開了也不改變遊戲結果）
    B. 量出來的數字是對的（門檻、最嚴重 3 次、背景回來不誤報、換關歸零）
    C. 真機上叫得出來（真實觸控點版本號 5 下就出現；小螢幕不超框；全是 ASCII）

  1. 預設關閉：#perfHud 隱藏、PERF.on=false
  2. 真實觸控：點版本號 5 下 → 面板出現；文字以 FPS 開頭、全是 ASCII
  3. 進第 10 關：面板顯示 Lv10、本關幀數會增加、FPS/ms 是合理數字
  4. 門檻（合成時間戳，確定性）：25ms 不算、25.1 算 >25、50 只算 >25、50.1 兩個都算；
     最嚴重 3 次由大到小、標記秒數與是否在選卡（p）
  4b. 邊角：120Hz 螢幕（Pixel 10 Pro）顯示約 120 FPS；環狀緩衝繞圈後只看最近 1 秒；
      沒有 performance.memory（Safari／Firefox）時不丟錯、只省略 heap
  5. 不在關卡中（G.running=false）的幀不算進本關統計
  6. visibilitychange 之後的第一幀不算（背景回來不是卡頓）；量測工具自證：沒觸發時同樣的間隔會被算
  7. 換一關（start()）→ 本關統計歸零
  8. 真的卡一下（主執行緒忙 80ms）→ >50ms 增加、worst 出現 ≥75ms
  9. pointer-events:none：面板中心點 elementFromPoint 拿到的不是面板
  10. 280／320／390 寬：面板不超出螢幕右緣
  11. 固定種子＋固定時間戳重播第 10 關 30 秒：監視器開／關的遊戲狀態逐欄相同
      （對照組：關／關相同；擾動組：多呼叫一次 Math.random 必須不同——證明比對抓得到差異）
  12. 再點 5 下 → 面板隱藏、PERF.on=false；全程沒有 pageerror

用法：python3 tests/py_perf_hud.py
"""
import http.server, socketserver, threading, functools, sys, json, re, time
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 9200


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


def poll(pg, expr, timeout=30000, arg=None):
    """輪詢直到條件成立（不用固定毫秒等待，見 AGENTS.md 3-1）。"""
    if arg is None:
        pg.wait_for_function(expr, timeout=timeout, polling=100)
    else:
        pg.wait_for_function(expr, arg=arg, timeout=timeout, polling=100)


def tap_version(pg, want, tries=3):
    """用真實觸控連點版本號 5 下，直到 DIAG_ON===want。回傳說明字串。
    既有規則：每下間隔 >1.2 秒就重新計數（v0.9.20）。
    實測（2026-12-15，12 份平行＋2 條佔 CPU 程序）：5 下全部打在 #diag 上，但兩下之間
    383～2589ms——Playwright 每次觸控往返超過 1.2 秒，計數器被重設。那是測試機時序，
    不是功能壞掉（真人連點不會這麼慢）。所以用量到的資料分類，而不是放寬或碰運氣：
      ・有效的一次（5 下都打在 #diag、每下間隔 ≤1.1 秒）卻沒切換 → 判紅（功能真的壞了）
      ・每一次都因間隔 >1.1 秒而無效 → 改在一次執行內對 #diag 派送 5 下 pointerdown
        （走同一個處理函式，確定性），並在輸出標明是退回這條路。"""
    # 儀器：記下每一下 pointerdown 真正落在哪個元素、距離上一下幾毫秒，失敗時印出來
    pg.evaluate("""()=>{ if(window.__tapLog) return; window.__tapLog=[];
      document.addEventListener('pointerdown',e=>{ __tapLog.push({t:Math.round(performance.now()),
        id:(e.target&&(e.target.id||e.target.tagName))||'', taps:diagTaps}); },true); }""")
    logs = []
    for k in range(1, tries + 1):
        if pg.evaluate("DIAG_ON") == want:
            return "已是目標狀態" if k == 1 else f"真實觸控，第 {k - 1} 次成功"
        poll(pg, "performance.now() - diagTapT > 1300")
        pg.evaluate("__tapLog.length=0")
        box = pg.locator('#diag').bounding_box()
        for _ in range(5):
            pg.touchscreen.tap(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
        try:
            poll(pg, f"DIAG_ON==={'true' if want else 'false'}", 5000)
            return f"真實觸控，第 {k} 次成功"
        except Exception:
            log = pg.evaluate("__tapLog.slice()")
            row = [(x['id'], x['t'] - log[i - 1]['t'] if i else 0) for i, x in enumerate(log)]
            logs.append(row)
            if len(row) == 5 and all(i == 'diag' for i, _ in row) and max(g for _, g in row) <= 1100:
                raise AssertionError(f"有效的連點（5 下都在版本號、間隔都 ≤1.1 秒）卻沒有切到 DIAG_ON={want}：{row}")
            continue
    if any(i != 'diag' for row in logs for i, _ in row):
        raise AssertionError(f"觸控沒有打在版本號上：{logs}")
    pg.evaluate("""()=>{ const el=document.getElementById('diag');
      for(let i=0;i<5;i++) el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch'})); }""")
    poll(pg, f"DIAG_ON==={'true' if want else 'false'}", 5000)
    return f"真實觸控 {tries} 次都因測試機太慢而無效（間隔 ms：{[[g for _, g in r] for r in logs]}），改用同一處理函式派送"


# 重播：同一個種子、同一串時間戳，直接呼叫 loop(now)。
# requestAnimationFrame 先換成空函式，真正的 rAF 迴圈在這次 evaluate 之後就停了，
# 不會在重播途中插進來改 G。整段在一次同步 evaluate 裡跑完。
REPLAY = """
(mode) => {
  window.requestAnimationFrame = () => 0;
  let seed = 20261215, calls = 0;
  Math.random = () => { calls++; return (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296; };
  META = {}; LV_IDX = 9; start();
  G.hasMoved = true; DIAG.touch = 3;
  DIAG_ON = (mode === 'on');
  let now = 100000; lastT = now;
  for (let i = 0; i < 1800; i++) {          // 1800 × 1/60 秒 = 30 秒遊戲時間
    now += 1000 / 60;
    G.P.hearts = G.P.maxHearts;             // 不死：兩組都做同一件事
    if (G.paused) { const c = cardsEl.querySelector('.card'); if (c) c.click(); }
    if (mode === 'perturb' && i === 900) Math.random();
    loop(now);
  }
  const r = x => Math.round(x * 1000) / 1000;
  return {
    calls, t: r(G.t), kills: G.kills, lv: G.P.lv, xp: r(G.P.xp), hearts: G.P.hearts,
    px: r(G.P.x), py: r(G.P.y), wep: JSON.stringify(G.P.wep),
    E: G.E.map(e => [e.type || e.kind || '', r(e.x), r(e.y), r(e.hp)]),
    EB: G.EB.length, B: G.B.length, GEM: G.GEM.length, GOO: G.GOO.length,
    waveIdx: G.waveIdx, bossDone: JSON.stringify(G.bossDone), perfOn: PERF.on,
  };
}
"""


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
        dev = dict(p.devices['Pixel 7'])
        dev['locale'] = 'en-US'
        ctx = browser.new_context(**dev)
        pg = ctx.new_page()
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(url)
        poll(pg, "typeof G!=='undefined' && typeof PERF!=='undefined' && document.getElementById('diag').textContent.length>0")

        print("1. 預設關閉")
        t0 = pg.evaluate("lastT")
        poll(pg, f"lastT > {t0} + 300")          # 遊戲迴圈真的跑過一段時間再檢查
        hidden = pg.evaluate("document.getElementById('perfHud').classList.contains('hide')")
        check(hidden and pg.evaluate("PERF.on===false && DIAG_ON===false"), "面板隱藏、PERF.on=false、DIAG_ON=false")

        print("2. 真實觸控點版本號 5 下")
        box = pg.locator('#diag').bounding_box()
        check(box is not None and box['width'] > 0, f"版本號在主畫面上看得到（{box}）")
        print("     （" + tap_version(pg, True) + "）")
        poll(pg, "!document.getElementById('perfHud').classList.contains('hide')", 5000)
        poll(pg, "/^FPS \\d/.test(document.getElementById('perfHud').textContent)", 10000)
        txt = pg.evaluate("document.getElementById('perfHud').textContent")
        check(txt.startswith('FPS '), "面板出現且以 FPS 開頭")
        check(re.fullmatch(r'[\x20-\x7e\n]*', txt) is not None, "面板文字全是 ASCII（不需要 11 語系翻譯，英文模式也不會冒出中日韓字）")

        print("3. 進第 10 關")
        pg.evaluate("()=>{ META={}; LV_IDX=9; start(); G.hasMoved=true; DIAG.touch=3; }")
        poll(pg, "PERF.frames>=30 && document.getElementById('perfHud').textContent.includes('Lv10')", 60000)
        txt = pg.evaluate("document.getElementById('perfHud').textContent")
        m = re.search(r'FPS ([\d.]+)\s+p95 (\d+)\s+max (\d+) ms', txt)
        j = re.search(r'js upd ([\d.]+) \+ draw ([\d.]+) ms', txt)
        check(m is not None and 0 < float(m.group(1)) < 1000 and int(m.group(2)) <= int(m.group(3)),
              f"FPS 合理、p95 ≤ max（{m.group(0) if m else txt!r}）")
        check(j is not None and float(j.group(2)) > 0, f"draw 耗時 > 0（{j.group(0) if j else txt!r}）")
        check(re.search(r'Lv10 \d+s\s+>25ms \d+\s+>50ms \d+\s+/\d+', txt) is not None, "顯示關卡、秒數、>25ms/>50ms 次數與本關幀數")
        check(re.search(r'E\d+ eB\d+ B\d+ PT\d+ GOO\d+', txt) is not None, "顯示場上物件數")
        check(re.search(r'\dx \d+x\d+', txt) is not None, "顯示 DPR 與畫布解析度")
        print("     面板內容：" + txt.replace('\n', ' | '))

        print("4~7. 統計規則（合成時間戳，確定性）")
        r = pg.evaluate("""() => {
          const save = {last: PERF.last, g: PERF.g, frames: PERF.frames, l25: PERF.l25, l50: PERF.l50, worst: PERF.worst.slice(), paused: G.paused, running: G.running, t: G.t};
          const out = {};
          const frame = (gap) => { const t = PERF.last + gap; perfBegin(t); PERF.t0 = performance.now(); perfEnd(t); };
          perfLevelReset(); PERF.last = 1e6; G.running = true; G.paused = false;
          G.t = 10; frame(16.7); frame(25);     out.a = [PERF.frames, PERF.l25, PERF.l50];   // 25 不算
          G.t = 11; frame(25.1);                out.b = [PERF.l25, PERF.l50];                // 25.1 算 >25
          G.t = 12; frame(50);                  out.c = [PERF.l25, PERF.l50];                // 50 只算 >25
          G.t = 13; G.paused = true; frame(50.1); G.paused = false; out.d = [PERF.l25, PERF.l50];
          G.t = 14; frame(40);
          out.worst = PERF.worst.map(w => [Math.round(w.ms * 10) / 10, Math.round(w.t), w.p]);
          perfShow(); out.txt = PERF.el.textContent;
          // 5. 不在關卡中不算
          const f0 = PERF.frames; G.running = false; frame(80); out.menu = [PERF.frames - f0, PERF.l50]; G.running = true;
          // 6. 背景回來的第一幀不算；對照：沒觸發 visibilitychange 時同樣的間隔會被算
          const v0 = PERF.l50; document.dispatchEvent(new Event('visibilitychange')); frame(3000); out.vis = PERF.l50 - v0;
          const v1 = PERF.l50; frame(3000); out.visCtl = PERF.l50 - v1;
          Object.assign(PERF, {last: save.last, g: save.g, frames: save.frames, l25: save.l25, l50: save.l50, worst: save.worst});
          G.paused = save.paused; G.running = save.running; G.t = save.t;
          return out;
        }""")
        check(r['a'] == [2, 0, 0], f"16.7ms、25ms 都不算卡頓（幀數/25/50 = {r['a']}）")
        check(r['b'] == [1, 0], f"25.1ms 算 >25、不算 >50（{r['b']}）")
        check(r['c'] == [2, 0], f"50ms 只算 >25（{r['c']}）")
        check(r['d'] == [3, 1], f"50.1ms 兩個都算（{r['d']}）")
        check(r['worst'] == [[50.1, 13, True], [50, 12, False], [40, 14, False]],
              f"最嚴重 3 次由大到小、記秒數與選卡中（{r['worst']}）")
        check('worst 50@13p 50@12s 40@14s' in r['txt'], f"面板顯示 worst 行（{r['txt'].splitlines()[3] if len(r['txt'].splitlines())>3 else r['txt']!r}）")
        check(r['menu'] == [0, 1], f"G.running=false 時的 80ms 幀不算進本關（{r['menu']}）")
        check(r['vis'] == 0 and r['visCtl'] == 1, f"visibilitychange 後的 3 秒間隔不算（{r['vis']}）；對照組沒觸發時會算（{r['visCtl']}）")

        print("4b. 邊角：120Hz 螢幕、環狀緩衝繞圈、沒有 performance.memory")
        r = pg.evaluate("""() => {
          const save = {last: PERF.last, i: PERF.i, n: PERF.n, gap: PERF.gap.slice(), upd: PERF.upd.slice(), drw: PERF.drw.slice(),
                        frames: PERF.frames, l25: PERF.l25, l50: PERF.l50, worst: PERF.worst.slice()};
          const frame = (gap) => { const t = PERF.last + gap; perfBegin(t); PERF.t0 = performance.now(); perfEnd(t); };
          PERF.last = 2e6; PERF.n = 0; PERF.i = 0;
          for (let k = 0; k < 300; k++) frame(1000 / 120);   // Pixel 10 Pro：120Hz，300 幀 > 256 格緩衝
          const s120 = perfStats();
          for (let k = 0; k < 100; k++) frame(1000 / 60);    // 掉回 60Hz：最近 1 秒應該全是 16.7ms
          const s60 = perfStats();
          const out = {fps120: s120.fps, p95_120: s120.p95, n120: s120.n, n: PERF.n, fps60: s60.fps, max60: s60.max};
          Object.defineProperty(performance, 'memory', {value: undefined, configurable: true});
          try { perfShow(); out.noMem = PERF.el.textContent; out.noMemErr = ''; } catch (e) { out.noMemErr = String(e); }
          delete performance.memory;
          Object.assign(PERF, save);
          return out;
        }""")
        check(abs(r['fps120'] - 120) < 1 and round(r['p95_120']) == 8 and r['n'] == 256,
              f"120Hz：FPS {r['fps120']:.1f}、p95 {r['p95_120']:.2f}ms；300 幀後緩衝停在 256 格（{r['n']}）")
        check(abs(r['fps60'] - 60) < 1 and r['max60'] < 17,
              f"繞圈後只看最近 1 秒：FPS {r['fps60']:.1f}、max {r['max60']:.2f}ms（沒有混到舊的 120Hz 資料）")
        check(r['noMemErr'] == '' and 'heap' not in r['noMem'] and 'FPS' in r['noMem'],
              f"沒有 performance.memory 時不丟錯、只省略 heap（{r['noMemErr'] or r['noMem'].splitlines()[-1]}）")

        print("7. 換一關 → 本關統計歸零")
        # 假資料要大到真實掉幀碰不到：滿載時換關後本來就會真的掉好幾幀 >25ms（2026-12-15 量到 8 幀），
        # 舊的 +7／<7 只留 7 幀餘裕。perfEnd 每幀先加 frames 才加 l25/l50，所以歸零後兩者一定 ≤ frames。
        pg.evaluate("()=>{ PERF.l25+=100000; PERF.l50+=100000; PERF.worst=[{ms:999,t:1,p:false}]; }")
        pg.evaluate("()=>{ LV_IDX=0; start(); G.hasMoved=true; DIAG.touch=3; }")
        poll(pg, "PERF.g===G && PERF.frames>=3")
        st = pg.evaluate("({l25:PERF.l25,l50:PERF.l50,frames:PERF.frames,worst:PERF.worst.map(w=>w.ms)})")
        check(999 not in st['worst'] and st['l25'] <= st['frames'] and st['l50'] <= st['frames'], f"start() 後統計歸零（{st}）")

        print("8. 真的卡一下（主執行緒忙 80ms）")
        poll(pg, "PERF.frames>=10")
        before = pg.evaluate("PERF.l50")
        pg.evaluate("""()=>{ const d=draw; let once=true;
          draw=function(){ d(); if(once){ once=false; const t=performance.now(); while(performance.now()-t<80){} } }; }""")
        poll(pg, f"PERF.l50>{before} && PERF.worst.some(w=>w.ms>=75)", 10000)
        st = pg.evaluate("({l50:PERF.l50,worst:PERF.worst.map(w=>[Math.round(w.ms),Math.round(w.t)]),t:G.t})")
        check(st['l50'] > before and any(w[0] >= 75 for w in st['worst']), f">50ms 增加、worst 抓到 ≥75ms（{st}）")
        check(all(0 <= w[1] <= st['t'] + 1 for w in st['worst']), "worst 的秒數落在本關時間內")

        print("9. 面板不攔截點擊")
        hit = pg.evaluate("""()=>{ const b=document.getElementById('perfHud').getBoundingClientRect();
          const el=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
          return {id: el&&el.id, pe: getComputedStyle(document.getElementById('perfHud')).pointerEvents}; }""")
        check(hit['id'] != 'perfHud' and hit['pe'] == 'none', f"中心點拿到的是 {hit['id']!r}、pointer-events={hit['pe']}")

        print("10. 小螢幕不超框")
        pg.evaluate("()=>{ G.E.length=0; for(let i=0;i<140;i++) spawnEnemy('slime',1); PERF.l25=12345; PERF.l50=1234; PERF.frames=99999; PERF.worst=[{ms:1234.5,t:199,p:true},{ms:999,t:188,p:false},{ms:888,t:177,p:false}]; perfShow(); }")
        for w in (280, 320, 390):
            pg.set_viewport_size({'width': w, 'height': 640})
            pg.evaluate("perfShow()")
            b = pg.evaluate("(()=>{const r=document.getElementById('perfHud').getBoundingClientRect();return [r.left,r.right,r.top,r.bottom];})()")
            check(b[0] >= 0 and b[1] <= w and b[3] <= 640, f"{w}px：面板 {round(b[0])}~{round(b[1])}，底 {round(b[3])}")
        pg.set_viewport_size({'width': dev['viewport']['width'], 'height': dev['viewport']['height']})

        print("12. 再點 5 下關閉")
        pg.evaluate("()=>{ G.running=false; showMenu(); }")
        poll(pg, "(()=>{const r=document.getElementById('diag').getBoundingClientRect();return r.width>0&&r.height>0;})()")
        print("     （" + tap_version(pg, False) + "）")
        poll(pg, "DIAG_ON===false && PERF.on===false && document.getElementById('perfHud').classList.contains('hide')", 5000)
        check(True, "面板隱藏、PERF.on=false")
        check(not errors, f"整段沒有 pageerror（{errors[:3]}）")
        ctx.close()

        print("11. 固定種子重播（第 10 關 30 秒）")
        res = {}
        for mode in ('off', 'off2', 'on', 'perturb'):
            # 小畫面：重播每頁 10.6 秒 → 4.4 秒（容器單獨跑），平行滿載時才不會逾時；開／關比的是同一個尺寸
            c = browser.new_context(viewport={'width': 200, 'height': 300}, device_scale_factor=1, locale='en-US')
            q = c.new_page()
            errs = []
            q.on('pageerror', lambda e: errs.append(str(e)))
            q.goto(url)
            poll(q, "typeof G!=='undefined' && typeof PERF!=='undefined'")
            res[mode] = q.evaluate(REPLAY, 'on' if mode == 'on' else mode)
            check(not errs, f"{mode}：沒有 pageerror（{errs[:2]}）")
            c.close()
        off, off2, on, pert = res['off'], res['off2'], res['on'], res['perturb']
        print(f"     off：t={off['t']} kills={off['kills']} lv={off['lv']} 敵人={len(off['E'])} 亂數呼叫={off['calls']}")
        # 頓幀（擊殺／升級）與選卡暫停期間關卡時鐘不走，所以 1800 幀不會正好 30 秒（實測約 28.3）
        check(off['t'] >= 25 and off['kills'] > 0 and len(off['E']) > 0, "重播真的有在玩（時間 ≥25 秒、有擊殺、有敵人）")
        check(json.dumps(off, sort_keys=True) == json.dumps(off2, sort_keys=True), "對照組：關／關逐欄相同（重播是確定性的）")
        check(json.dumps(pert, sort_keys=True) != json.dumps(off, sort_keys=True), "擾動組：多一次 Math.random 就不同（比對抓得到差異）")
        on_cmp = dict(on); on_cmp.pop('perfOn')
        off_cmp = dict(off); off_cmp.pop('perfOn')
        check(on['perfOn'] is True and off['perfOn'] is False, "on 組監視器真的有開、off 組沒開")
        check(json.dumps(on_cmp, sort_keys=True) == json.dumps(off_cmp, sort_keys=True), "監視器開／關：遊戲狀態逐欄相同（含亂數呼叫次數）")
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
