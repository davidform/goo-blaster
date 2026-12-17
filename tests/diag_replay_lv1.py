#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""診斷工具（不在 run_tests.sh 裡）：固定種子重播第 1 關，用來證明「這一版碰不到戰鬥」。

什麼時候用：全套滿載時 py_test9 逾時或結果跟平常不一樣，想知道是遊戲變了還是機器忙。
做法：亂數、performance.now／Date.now、requestAnimationFrame、setTimeout／setInterval 全部換成虛擬時鐘，
一幀一幀手動推進（每幀 1/60 秒），所以結果跟機器快慢無關。bot 邏輯直接取自 py_test9.py 的 DUMB（一個字都沒改）。
打到第 1 關結束＋結算後 4 秒，印出整段軌跡的雜湊、亂數次數、擊殺、愛心、金幣、存檔雜湊。

用法：
  python3 tests/diag_replay_lv1.py <index.html 路徑> <種子> [perturb]
兩版各跑同一個種子，輸出逐欄相同＝戰鬥完全沒被改到。
先驗證工具：同版同種子跑兩次要相同；加 perturb（開打前多抽一次亂數）要不同。
v0.9.99 寫過一支同樣的工具但放在暫存區遺失了，v0.9.104 重寫後放進 repo。
"""
import sys, json, hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright
html, seed = sys.argv[1], int(sys.argv[2]); perturb = len(sys.argv) > 3
INIT = r"""
(()=>{let s=%d>>>0,calls=0;
Math.random=function(){calls++;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
window.__rc=()=>calls;let now=0;const base=1767225600000;
performance.now=()=>now;Date.now=()=>base+Math.floor(now);
const raf=[];window.requestAnimationFrame=cb=>{raf.push(cb);return raf.length};window.cancelAnimationFrame=()=>{};
const T=[];let tid=1;
window.setTimeout=(f,ms,...a)=>{const id=tid++;T.push({id,at:now+(+ms||0),f,a,rep:0});return id};
window.setInterval=(f,ms,...a)=>{const id=tid++;T.push({id,at:now+(+ms||0),f,a,rep:Math.max(1,+ms||0)});return id};
window.clearTimeout=window.clearInterval=id=>{const i=T.findIndex(t=>t.id===id);if(i>=0)T.splice(i,1)};
window.__step=(n)=>{for(let k=0;k<n;k++){now+=1000/60;
  for(;;){T.sort((a,b)=>a.at-b.at||a.id-b.id);const t=T[0];if(!t||t.at>now)break;if(t.rep)t.at+=t.rep;else T.shift();if(typeof t.f==='function')t.f(...t.a);}
  const q=raf.splice(0);for(const cb of q)cb(now);}};
})();""" % seed
DUMB = (Path(__file__).resolve().parent/'py_test9.py').read_text().split('DUMB = r"""')[1].split('"""')[0]
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    c = b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    c.add_init_script(INIT)
    p = c.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(Path(html).resolve().as_uri())
    p.wait_for_function("typeof start==='function'&&typeof LEVELS!=='undefined'&&typeof __step==='function'")
    p.evaluate("__step(30)")
    if perturb: p.evaluate("Math.random()")
    p.evaluate("()=>{LV_IDX=0;start();}")
    p.evaluate("__step(2)")
    p.evaluate(DUMB)
    trace = []; frames = 0; after = None
    while frames < 60*600:
        p.evaluate("__step(60)"); frames += 60
        r = p.evaluate("({t:+G.t.toFixed(3),x:+G.P.x.toFixed(2),y:+G.P.y.toFixed(2),h:G.P.hearts,k:G.kills,lv:G.P.lv,e:G.E.length,rc:__rc(),over:!!G.over,win:!!G.win})")
        trace.append(r)
        if r['over'] and after is None: after = frames
        if after is not None and frames - after >= 240: break
    fin = p.evaluate("""({rc:__rc(),kills:G.kills,hearts:G.P.hearts,win:!!G.win,t:G.t,lv:G.P.lv,
        coins:(typeof COINS!=='undefined'?COINS:null),progress:PROGRESS,
        save:(()=>{try{return localStorage.getItem(Object.keys(localStorage).find(k=>/goo/i.test(k))||'')}catch(e){return null}})(),
        ui:[...document.querySelectorAll('.panel:not(.hide)')].map(e=>e.id).join(',')})""")
    b.close()
h = hashlib.sha256(json.dumps(trace).encode()).hexdigest()[:16]
fin['save'] = hashlib.sha256((fin['save'] or '').encode()).hexdigest()[:12]
print(json.dumps({"html":Path(html).name,"seed":seed,"perturb":perturb,"frames":frames,"trace":h,"fin":fin,"errs":errs},ensure_ascii=False))
