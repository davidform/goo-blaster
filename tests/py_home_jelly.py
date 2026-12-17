"""v0.9.100 主畫面＝B「果凍群島」：釘住設計、11 語言排版與「看得見但不擋路」的裝飾。

為什麼要這支：既有的 py_town_home / py_viewport_layout 只管「點得到、不重疊、不捲動」，
換一整套美術也照樣全綠——它們抓不到這次可能壞掉的東西：
  1. 島座、漸層、星星、果凍共用 <defs>，id 一撞名或少一個，整排建築就變成黑色或消失
     （實作時真的發生過：野餐島上的小果凍沒指定顏色，畫成黑色）
  2. 地名不在字母中間被切斷（fitTownLabels：先縮字，最後才退回 anywhere）
  3. 果凍居民不能擋住點擊；種子／花瓣小標籤不能蓋住城堡（568×320 實際蓋過）
  4. 安全區遮罩在主畫面跟著變紫，但進到其他頁要變回來
v0.9.99 上跑這支一定紅（沒有島座），v0.9.100 綠。
"""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from test_paths import ARTIFACTS, GAME_ROOT, BROWSER_CHANNEL

SIZES = [(320, 568), (390, 844), (844, 390), (568, 320), (640, 360), (1024, 768), (1280, 900)]
fails = []
def check(ok, *msg):
    if not ok: fails.append(' '.join(str(m) for m in msg))

STATIC = r"""()=>{
  const r={};
  const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);
  r.dupIds=[...new Set(ids.filter((x,i)=>ids.indexOf(x)!==i))];
  const refs=new Set();
  for(const e of document.querySelectorAll('#townScene *')){
    for(const a of ['href','fill','stroke']){const v=e.getAttribute(a)||'';const m=v.match(/#(tj[A-Za-z]+)/);if(m)refs.add(m[1]);}
  }
  r.refs=[...refs].sort();r.missing=r.refs.filter(id=>!document.getElementById(id));
  // 用到 #tjJelly 的 <use> 一定要指定顏色（身體的 fill 留給 use 決定）
  r.jellyNoFill=[...document.querySelectorAll('#townScene use')].filter(u=>u.getAttribute('href')==='#tjJelly'&&!u.getAttribute('fill')).length;
  r.islands=[...document.querySelectorAll('.townPlace')].map(b=>b.dataset.place+':'+!!b.querySelector('use[href="#tjBase"]'));
  r.title=document.querySelector('#menu>h1').textContent;
  return r;}"""

LAYOUT = r"""()=>{
  const r={labels:[],slimeBlocks:[],chipOverCastle:0};
  const ov=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
  for(const b of document.querySelectorAll('.townPlace')){
    const s=b.querySelector('span'),cs=getComputedStyle(s);
    const lines=Math.round((s.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom))/parseFloat(cs.lineHeight));
    r.labels.push({place:b.dataset.place,text:s.textContent,ok:s.textContent===T(b.dataset.label),
      overflow:s.scrollWidth>s.clientWidth+1,lines,font:parseFloat(cs.fontSize),wrap:s.style.overflowWrap||cs.overflowWrap,wb:cs.wordBreak,
      inside:(()=>{const a=s.getBoundingClientRect(),c=b.getBoundingClientRect();return a.top>=c.top-1&&a.bottom<=c.bottom+1&&a.left>=c.left-1&&a.right<=c.right+1})()});
  }
  for(const sl of document.querySelectorAll('.tjSlime')){
    const q=sl.getBoundingClientRect(),hit=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2);
    if(hit&&hit.closest('.tjSlime'))r.slimeBlocks.push(sl.getAttribute('class'));
  }
  const sv=document.querySelector('.townPlace[data-place=gate]>svg');if(!sv)return r;const svg=sv.getBoundingClientRect();
  // 最壞情況：數字最寬（只改畫面上的字，不動存檔；下次 renderTown() 會重畫）
  let o=0;for(const c of document.querySelectorAll('#townResources span')){c.textContent=c.textContent.replace(/\d+/,'999');o+=ov(c.getBoundingClientRect(),svg);}
  r.chipOverCastle=o/(svg.width*svg.height);
  return r;}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(channel=BROWSER_CHANNEL)
    c = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True); c.set_offline(True)
    p = c.new_page(); errors = []; p.on('pageerror', lambda e: errors.append(str(e)))
    c.new_cdp_session(p).send('Emulation.setCPUThrottlingRate', {'rate': int(os.getenv('GOO_UI_CPU', '1'))})
    p.goto((Path(GAME_ROOT) / 'index.html').as_uri())
    p.wait_for_function("document.querySelectorAll('.townPlace').length===6")
    initial = p.evaluate('JSON.stringify([PROGRESS,COINS,META,GARDEN])')

    # ── 1. 設計本體：六座島、共用圖樣都找得到、沒有撞名 ──
    st = p.evaluate(STATIC)
    check(all(x.endswith(':true') for x in st['islands']), '每個地點都要有島座（#tjBase）', st['islands'])
    check(not st['dupIds'], '整份文件不可有重複 id（漸層會指到錯的那個）', st['dupIds'])
    check(len(st['refs']) >= 8 and not st['missing'], '小鎮引用的圖樣都要存在', st['refs'], '缺', st['missing'])
    check(st['jellyNoFill'] == 0, '每隻果凍都要指定顏色，否則畫成黑色', st['jellyNoFill'])
    check(st['title'] == 'GOO BLASTER', '標題文字不可變', st['title'])
    look = p.evaluate("""()=>{const g=(sel,prop,pseudo)=>{const e=document.querySelector(sel);return e?getComputedStyle(e,pseudo||null)[prop]:'(missing)'};
        return {bg:g('#menu','backgroundImage'),goo:g('#menu>h1 .logoGoo','color'),
        gate:g('.townPlace[data-place=gate]>span','backgroundImage'),shop:g('.townPlace[data-place=shop]>span','backgroundImage'),
        mask:g('.ui','backgroundColor','::before'),pill:g('#hubNav','borderTopLeftRadius','::before')}}""")
    check('gradient' in look['bg'] and 'rgb(104, 68, 189)' in look['bg'], '主畫面背景＝紫色漸層', look['bg'])
    check(look['goo'] == 'rgb(255, 223, 90)', '標題 GOO 是黃色', look['goo'])
    check(look['gate'] != look['shop'] and 'rgb(255, 222, 81)' in look['gate'], '冒險入口的標籤要跟其他地點不同（黃色）', look['gate'])
    check(look['mask'] == 'rgb(104, 68, 189)', '主畫面的安全區遮罩跟著變紫', look['mask'])
    check(look['pill'].endswith('px') and float(look['pill'][:-2]) >= 20, '底部導覽是圓角藥丸', look['pill'])

    # ── 2. 11 語言 × 6 種螢幕：地名翻對、不超框、最多兩行、只在空白／軟連字號換行 ──
    combos = 0; worst = 99.0; shots = ARTIFACTS / 'home-jelly'; shots.mkdir(exist_ok=True)
    for w, h in SIZES:
        p.set_viewport_size({'width': w, 'height': h})
        for lang in p.evaluate('Object.keys(L10N)'):
            p.evaluate("v=>{applyLanguage(v);setHubPage('home')}", lang)
            r = p.evaluate(LAYOUT); combos += 1
            for L in r['labels']:
                tag = (w, h, lang, L['place'], L['text'])
                check(L['ok'], '地名要是這個語言的翻譯', tag)
                check(not L['overflow'], '地名不可超框', tag)
                check(L['lines'] <= 2, '地名最多兩行', tag, L['lines'])
                check(L['font'] >= 9.5, '縮字不可小於 9.5px', tag, L['font'])
                check(L['wrap'] == 'normal' and L['wb'] in ('keep-all', 'normal'), '不可在字母中間切斷（不可退回 anywhere）', tag, L['wrap'], L['wb'])
                check(L['inside'], '標籤要在按鈕範圍內', tag)
                worst = min(worst, L['font'])
            check(not r['slimeBlocks'], '果凍居民不能擋住點擊', (w, h, lang), r['slimeBlocks'])
            check(r['chipOverCastle'] <= 0.02, '種子／花瓣小標籤不能蓋住城堡', (w, h, lang), round(r['chipOverCastle'], 3))
        p.evaluate("applyLanguage('en');setHubPage('home')")
        p.screenshot(path=str(shots / f'home-{w}x{h}.png'))

    # ── 3. 離開主畫面：遮罩變回原本顏色；動畫在減少動態時停止 ──
    p.set_viewport_size({'width': 390, 'height': 844})
    p.locator('.townPlace[data-place="picnic"]').tap()   # v0.9.104 起五個分頁都是果凍群島，只剩節慶小遊戲頁沒換（從野餐島進去）
    p.wait_for_function("document.getElementById('garden').classList.contains('themePage')")
    mask = p.evaluate("getComputedStyle(document.querySelector('.ui'),'::before').backgroundColor")
    check(mask != 'rgb(104, 68, 189)', '其他分頁的安全區遮罩不可是紫色', mask)
    p.locator('#btnHome').tap()
    p.emulate_media(reduced_motion='reduce')
    anim = p.evaluate("[...document.querySelectorAll('.tjSlime')].map(e=>getComputedStyle(e).animationName)")
    check(anim and all(a == 'none' for a in anim), '減少動態時果凍不跳', anim)
    p.emulate_media(reduced_motion='no-preference')

    # ── 4. 點下去仍然去對的地方（換了排版，路徑不能換） ──
    p.locator('[data-place=gate]').tap(); check(p.locator('#btnPlay').is_visible(), '城堡 → 冒險頁')
    p.locator('#btnHome').tap(); p.locator('[data-place=shop]').tap(); check(p.locator('#shop').is_visible(), '糖果屋 → 強化頁')
    p.locator('#btnHome').tap()
    check(p.evaluate('JSON.stringify([PROGRESS,COINS,META,GARDEN])') == initial, '只是看主畫面，存檔不可變')
    check(not errors, '頁面錯誤', errors)

    report = {'build': p.evaluate('BUILD'), 'combos': combos, 'smallest_font': worst, 'fails': len(fails)}
    (ARTIFACTS / 'home-jelly.json').write_text(json.dumps(report, ensure_ascii=False))
    b.close()

if fails:
    for f in fails[:40]: print('❌', f)
    print(f'FAIL {len(fails)} 項（只列前 40）')
    raise SystemExit(1)
print(f"PASS {report['build']}：{combos} 種語言×螢幕組合，最小字 {worst}px，島座／圖樣／遮罩／點擊路徑全對")
